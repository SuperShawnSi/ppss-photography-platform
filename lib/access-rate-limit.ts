type AccessAttemptBucket = {
  attempts: number;
  windowStart: number;
  blockedUntil: number;
};

type AccessRateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
};

const DEFAULT_WINDOW_SECONDS = 10 * 60;
const DEFAULT_MAX_ATTEMPTS = 8;
const DEFAULT_BLOCK_SECONDS = 15 * 60;
const PRUNE_INTERVAL_MS = 60 * 1000;

const attemptsByClient = new Map<string, AccessAttemptBucket>();
let nextPruneAt = 0;

function readPositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.floor(parsed);
}

function getWindowMs(): number {
  return readPositiveInt(process.env.SITE_ACCESS_RATE_LIMIT_WINDOW_SECONDS, DEFAULT_WINDOW_SECONDS) * 1000;
}

function getMaxAttempts(): number {
  return readPositiveInt(process.env.SITE_ACCESS_RATE_LIMIT_MAX_ATTEMPTS, DEFAULT_MAX_ATTEMPTS);
}

function getBlockMs(): number {
  return readPositiveInt(process.env.SITE_ACCESS_RATE_LIMIT_BLOCK_SECONDS, DEFAULT_BLOCK_SECONDS) * 1000;
}

function pruneBuckets(now: number) {
  if (now < nextPruneAt) return;
  nextPruneAt = now + PRUNE_INTERVAL_MS;
  const windowMs = getWindowMs();
  for (const [key, bucket] of attemptsByClient.entries()) {
    const windowExpired = now - bucket.windowStart > windowMs;
    const noActiveBlock = bucket.blockedUntil <= now;
    if (windowExpired && noActiveBlock) {
      attemptsByClient.delete(key);
    }
  }
}

export function getAccessRateLimitState(clientKey: string, now = Date.now()): AccessRateLimitResult {
  pruneBuckets(now);
  const bucket = attemptsByClient.get(clientKey);
  if (!bucket) return { allowed: true, retryAfterSeconds: 0 };
  if (bucket.blockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((bucket.blockedUntil - now) / 1000),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function registerAccessFailure(clientKey: string, now = Date.now()): AccessRateLimitResult {
  pruneBuckets(now);
  const windowMs = getWindowMs();
  const maxAttempts = getMaxAttempts();
  const blockMs = getBlockMs();
  const existing = attemptsByClient.get(clientKey);

  let bucket: AccessAttemptBucket;
  if (!existing) {
    bucket = { attempts: 1, windowStart: now, blockedUntil: 0 };
  } else {
    const windowExpired = now - existing.windowStart > windowMs;
    bucket = windowExpired
      ? { attempts: 1, windowStart: now, blockedUntil: existing.blockedUntil }
      : { ...existing, attempts: existing.attempts + 1 };
  }

  if (bucket.attempts >= maxAttempts) {
    bucket.blockedUntil = now + blockMs;
    bucket.attempts = 0;
    bucket.windowStart = now;
  }

  attemptsByClient.set(clientKey, bucket);
  if (bucket.blockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((bucket.blockedUntil - now) / 1000),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function clearAccessFailures(clientKey: string) {
  attemptsByClient.delete(clientKey);
}
