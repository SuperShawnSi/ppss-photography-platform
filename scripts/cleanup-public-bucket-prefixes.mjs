import { DeleteObjectsCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";

const TARGET_PREFIXES = ["photos/", "private/"];
const DELETE_BATCH_SIZE = 1000;

function readRequiredEnv(name) {
  const value = (process.env[name] ?? "").trim();
  if (!value) {
    throw new Error(`Missing env: ${name}`);
  }
  return value;
}

function createClient() {
  const accountId = readRequiredEnv("R2_ACCOUNT_ID");
  const accessKeyId = readRequiredEnv("R2_ACCESS_KEY_ID");
  const secretAccessKey = readRequiredEnv("R2_SECRET_ACCESS_KEY");

  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
}

function resolvePublicBucketName() {
  const publicBucket = (process.env.R2_PUBLIC_BUCKET_NAME ?? "").trim();
  if (publicBucket) return publicBucket;
  return readRequiredEnv("R2_BUCKET_NAME");
}

async function listKeysByPrefix(client, bucket, prefix) {
  const keys = [];
  let continuationToken = undefined;

  do {
    const result = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      }),
    );

    for (const item of result.Contents ?? []) {
      if (item.Key) {
        keys.push(item.Key);
      }
    }

    continuationToken = result.IsTruncated ? result.NextContinuationToken : undefined;
  } while (continuationToken);

  return keys;
}

async function deleteKeys(client, bucket, keys) {
  for (let index = 0; index < keys.length; index += DELETE_BATCH_SIZE) {
    const batch = keys.slice(index, index + DELETE_BATCH_SIZE);
    await client.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: {
          Objects: batch.map((key) => ({ Key: key })),
          Quiet: true,
        },
      }),
    );

    console.log(`Deleted ${Math.min(index + batch.length, keys.length)}/${keys.length}`);
  }
}

async function main() {
  const apply = process.argv.includes("--apply");
  const bucket = resolvePublicBucketName();
  const client = createClient();

  const keysToDelete = [];
  for (const prefix of TARGET_PREFIXES) {
    const keys = await listKeysByPrefix(client, bucket, prefix);
    console.log(`Prefix "${prefix}": ${keys.length} object(s)`);
    keysToDelete.push(...keys);
  }

  if (keysToDelete.length === 0) {
    console.log("No objects matched target prefixes.");
    return;
  }

  console.log(`Total matched objects in "${bucket}": ${keysToDelete.length}`);
  if (!apply) {
    console.log("Dry run only. Re-run with --apply to execute deletion.");
    return;
  }

  await deleteKeys(client, bucket, keysToDelete);
  console.log("Deletion completed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
