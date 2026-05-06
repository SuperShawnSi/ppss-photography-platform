import { deriveInviteStatus, type AccessInviteStatus } from "@/lib/access-invite";
import { createServiceClient } from "@/lib/supabase/service";

export const metadata = {
  title: "Admin Dashboard",
};

type SiteStatsRow = {
  published_photo_count: number | null;
  total_collection_count: number | null;
};

type CategoryRow = {
  id: string;
  name: string;
  slug: string;
};

type InviteRow = {
  id: string;
  label: string | null;
  max_uses: number;
  used_count: number;
  expires_at: string;
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
};

type InviteLogRow = {
  status: "success" | "failed";
  reason: string | null;
  created_at: string;
};

type SiteEventRow = {
  event_type: string;
  path: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

type PhotoTitleRow = {
  id: string;
  title: string | null;
};

type TrafficDayRow = {
  key: string;
  label: string;
  pageView: number;
  photoDetailView: number;
  searchApply: number;
};

type DashboardData = {
  publishedFrames: number;
  totalCollections: number;
  activeInvites: number;
  inviteSuccessRate7d: number | null;
  trafficRows: TrafficDayRow[];
  topCollections: Array<{ slug: string; name: string; views: number }>;
  topPhotos: Array<{ id: string; title: string; views: number }>;
  inviteHealthRows: Array<{
    id: string;
    label: string;
    status: AccessInviteStatus;
    usedCount: number;
    maxUses: number;
    lastUsedAt: string | null;
    expiresAt: string;
  }>;
  systemHealth: {
    apiErrors24h: number;
    r2Misses24h: number;
    inviteFailures24h: number;
    telemetryEvents24h: number;
  };
};

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}

function formatPercent(value: number | null) {
  if (value === null) return "N/A";
  return `${value.toFixed(1)}%`;
}

function formatDateTime(value: string | null) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getRecentDaySlots(days: number): Array<{ key: string; label: string }> {
  const rows: Array<{ key: string; label: string }> = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = new Date(now);
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - i);
    const key = date.toISOString().slice(0, 10);
    const label = date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    rows.push({ key, label });
  }
  return rows;
}

function isWithinHours(dateTime: string, hours: number) {
  const ms = new Date(dateTime).getTime();
  if (!Number.isFinite(ms)) return false;
  return ms >= Date.now() - hours * 60 * 60 * 1000;
}

function extractCollectionSlug(event: SiteEventRow) {
  const fromMeta = event.metadata?.collectionSlug;
  if (typeof fromMeta === "string" && fromMeta.trim()) {
    return fromMeta.trim();
  }
  const matched = /^\/category\/([^/?#]+)/.exec(event.path);
  return matched?.[1] ? decodeURIComponent(matched[1]) : null;
}

function extractPhotoId(event: SiteEventRow) {
  const fromMeta = event.metadata?.photoId;
  if (typeof fromMeta === "string" && fromMeta.trim()) {
    return fromMeta.trim();
  }
  const matched = /^\/photo\/([^/?#]+)/.exec(event.path);
  return matched?.[1] ? decodeURIComponent(matched[1]) : null;
}

async function loadDashboardData(): Promise<DashboardData | null> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return null;
  }

  const now = Date.now();
  const thirtyDaysAgoIso = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
  const sevenDaysAgoIso = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [
    siteStatsResult,
    categoriesResult,
    invitesResult,
    inviteLogsResult,
    siteEventsResult,
  ] = await Promise.all([
    supabase.from("site_stats").select("published_photo_count,total_collection_count").eq("key", "global").maybeSingle<SiteStatsRow>(),
    supabase.from("categories").select("id,name,slug").order("sort_order", { ascending: true }),
    supabase
      .from("access_invites")
      .select("id,label,max_uses,used_count,expires_at,revoked_at,last_used_at,created_at")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("access_invite_logs")
      .select("status,reason,created_at")
      .gte("created_at", thirtyDaysAgoIso)
      .order("created_at", { ascending: false })
      .limit(4000),
    supabase
      .from("site_events")
      .select("event_type,path,metadata,created_at")
      .gte("created_at", thirtyDaysAgoIso)
      .order("created_at", { ascending: false })
      .limit(8000),
  ]);

  const categories = (categoriesResult.data ?? []) as CategoryRow[];
  const invites = (invitesResult.data ?? []) as InviteRow[];
  const inviteLogs = (inviteLogsResult.data ?? []) as InviteLogRow[];
  const siteEvents = (siteEventsResult.data ?? []) as SiteEventRow[];

  const publishedFrames =
    Number(siteStatsResult.data?.published_photo_count ?? NaN) >= 0
      ? Number(siteStatsResult.data?.published_photo_count ?? 0)
      : 0;
  const totalCollections =
    Number(siteStatsResult.data?.total_collection_count ?? NaN) >= 0
      ? Number(siteStatsResult.data?.total_collection_count ?? 0)
      : 0;

  const activeInvites = invites.filter((invite) => deriveInviteStatus(invite) === "active").length;

  const inviteLogs7d = inviteLogs.filter((item) => item.created_at >= sevenDaysAgoIso);
  const inviteSuccessCount7d = inviteLogs7d.filter((item) => item.status === "success").length;
  const inviteSuccessRate7d = inviteLogs7d.length > 0 ? (inviteSuccessCount7d / inviteLogs7d.length) * 100 : null;

  const daySlots = getRecentDaySlots(14);
  const trafficMap = new Map<string, TrafficDayRow>();
  for (const slot of daySlots) {
    trafficMap.set(slot.key, {
      key: slot.key,
      label: slot.label,
      pageView: 0,
      photoDetailView: 0,
      searchApply: 0,
    });
  }
  for (const event of siteEvents) {
    const dayKey = event.created_at.slice(0, 10);
    const row = trafficMap.get(dayKey);
    if (!row) continue;
    if (event.event_type === "page_view") row.pageView += 1;
    if (event.event_type === "photo_detail_view") row.photoDetailView += 1;
    if (event.event_type === "search_apply") row.searchApply += 1;
  }
  const trafficRows = daySlots.map((slot) => trafficMap.get(slot.key)!);

  const categoryNameBySlug = new Map(categories.map((item) => [item.slug, item.name]));
  const collectionViewMap = new Map<string, number>();
  for (const event of siteEvents) {
    if (event.event_type !== "collection_open") continue;
    const slug = extractCollectionSlug(event);
    if (!slug) continue;
    collectionViewMap.set(slug, (collectionViewMap.get(slug) ?? 0) + 1);
  }
  const topCollections = Array.from(collectionViewMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([slug, views]) => ({
      slug,
      name: categoryNameBySlug.get(slug) ?? slug,
      views,
    }));

  const photoViewMap = new Map<string, number>();
  for (const event of siteEvents) {
    if (event.event_type !== "photo_detail_view") continue;
    const photoId = extractPhotoId(event);
    if (!photoId) continue;
    photoViewMap.set(photoId, (photoViewMap.get(photoId) ?? 0) + 1);
  }
  const topPhotoIds = Array.from(photoViewMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id]) => id);

  let photoTitleRows: PhotoTitleRow[] = [];
  if (topPhotoIds.length > 0) {
    const { data } = await supabase.from("photos").select("id,title").in("id", topPhotoIds);
    photoTitleRows = (data ?? []) as PhotoTitleRow[];
  }
  const titleById = new Map(photoTitleRows.map((item) => [item.id, item.title?.trim() || "Untitled"]));
  const topPhotos = topPhotoIds.map((id) => ({
    id,
    title: titleById.get(id) ?? "Untitled",
    views: photoViewMap.get(id) ?? 0,
  }));

  const inviteHealthRows = invites.slice(0, 8).map((invite) => ({
    id: invite.id,
    label: invite.label?.trim() || "Untitled",
    status: deriveInviteStatus(invite),
    usedCount: invite.used_count,
    maxUses: invite.max_uses,
    lastUsedAt: invite.last_used_at,
    expiresAt: invite.expires_at,
  }));

  const apiErrors24h = siteEvents.filter((event) => event.event_type === "api_error" && isWithinHours(event.created_at, 24)).length;
  const r2Misses24h = siteEvents.filter((event) => event.event_type === "r2_miss" && isWithinHours(event.created_at, 24)).length;
  const telemetryEvents24h = siteEvents.filter((event) => isWithinHours(event.created_at, 24)).length;
  const inviteFailures24h = inviteLogs.filter((item) => item.status === "failed" && isWithinHours(item.created_at, 24)).length;

  return {
    publishedFrames,
    totalCollections,
    activeInvites,
    inviteSuccessRate7d,
    trafficRows,
    topCollections,
    topPhotos,
    inviteHealthRows,
    systemHealth: {
      apiErrors24h,
      r2Misses24h,
      inviteFailures24h,
      telemetryEvents24h,
    },
  };
}

function OverviewCard({ title, value, note }: { title: string; value: string; note: string }) {
  return (
    <article className="rounded-lg border border-gray-200 bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</p>
      <p className="mt-2 text-2xl font-semibold text-gray-900">{value}</p>
      <p className="mt-1 text-xs text-gray-500">{note}</p>
    </article>
  );
}

function StatusPill({ status }: { status: AccessInviteStatus }) {
  const className =
    status === "active"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : status === "revoked"
        ? "border-red-200 bg-red-50 text-red-700"
        : status === "expired"
          ? "border-amber-200 bg-amber-50 text-amber-700"
          : "border-gray-200 bg-gray-100 text-gray-600";
  return <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${className}`}>{status}</span>;
}

export default async function AdminDashboardPage() {
  const data = await loadDashboardData();
  if (!data) {
    return (
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold text-gray-900">Admin Dashboard</h1>
        <p className="text-sm text-red-600">Dashboard data is unavailable. Please check `SUPABASE_SERVICE_ROLE_KEY` on this environment.</p>
      </section>
    );
  }

  const trafficMax = Math.max(
    ...data.trafficRows.map((row) => row.pageView + row.photoDetailView + row.searchApply),
    1,
  );

  return (
    <section className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Dashboard</h1>
        <p className="mt-1 text-sm text-gray-600">Traffic, invite health, and content performance in one place.</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <OverviewCard title="Published Frames" value={formatNumber(data.publishedFrames)} note="from site_stats.global" />
        <OverviewCard title="Total Collections" value={formatNumber(data.totalCollections)} note="current categories count" />
        <OverviewCard title="Active Invites" value={formatNumber(data.activeInvites)} note="not revoked/expired/exhausted" />
        <OverviewCard title="Invite Success Rate (7d)" value={formatPercent(data.inviteSuccessRate7d)} note="success / all attempts" />
      </div>

      <article className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="text-base font-semibold text-gray-900">Traffic (Last 14 Days)</h2>
        <p className="mt-1 text-xs text-gray-500">page_view / photo_detail_view / search_apply</p>
        <div className="mt-4 space-y-3">
          {data.trafficRows.map((row) => {
            const total = row.pageView + row.photoDetailView + row.searchApply;
            const width = `${Math.round((total / trafficMax) * 100)}%`;
            return (
              <div key={row.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs text-gray-600">
                  <span>{row.label}</span>
                  <span>
                    {row.pageView} / {row.photoDetailView} / {row.searchApply}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-gray-100">
                  <div className="h-2 rounded-full bg-gray-700" style={{ width }} />
                </div>
              </div>
            );
          })}
        </div>
      </article>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <article className="rounded-lg border border-gray-200 bg-white p-4">
          <h2 className="text-base font-semibold text-gray-900">Top Collections (30d)</h2>
          <div className="mt-3 space-y-2 text-sm">
            {data.topCollections.length === 0 ? (
              <p className="text-gray-500">No collection_open events yet.</p>
            ) : (
              data.topCollections.map((item) => (
                <div key={item.slug} className="flex items-center justify-between rounded-md border border-gray-100 px-3 py-2">
                  <span className="text-gray-800">{item.name}</span>
                  <span className="font-medium text-gray-900">{item.views}</span>
                </div>
              ))
            )}
          </div>
        </article>

        <article className="rounded-lg border border-gray-200 bg-white p-4">
          <h2 className="text-base font-semibold text-gray-900">Top Photos (30d)</h2>
          <div className="mt-3 space-y-2 text-sm">
            {data.topPhotos.length === 0 ? (
              <p className="text-gray-500">No photo_detail_view events yet.</p>
            ) : (
              data.topPhotos.map((item) => (
                <div key={item.id} className="flex items-center justify-between rounded-md border border-gray-100 px-3 py-2">
                  <span className="truncate pr-2 text-gray-800">{item.title}</span>
                  <span className="font-medium text-gray-900">{item.views}</span>
                </div>
              ))
            )}
          </div>
        </article>
      </div>

      <article className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="text-base font-semibold text-gray-900">Invite Health</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="py-2 pr-4">Label</th>
                <th className="py-2 pr-4">Usage</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">Last Used</th>
                <th className="py-2">Expires</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-700">
              {data.inviteHealthRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-3 text-sm text-gray-500">No invites yet.</td>
                </tr>
              ) : (
                data.inviteHealthRows.map((row) => (
                  <tr key={row.id}>
                    <td className="py-3 pr-4">{row.label}</td>
                    <td className="py-3 pr-4">{row.usedCount} / {row.maxUses}</td>
                    <td className="py-3 pr-4"><StatusPill status={row.status} /></td>
                    <td className="py-3 pr-4">{formatDateTime(row.lastUsedAt)}</td>
                    <td className="py-3">{formatDateTime(row.expiresAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </article>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <OverviewCard title="API Errors (24h)" value={formatNumber(data.systemHealth.apiErrors24h)} note="from site_events.api_error" />
        <OverviewCard title="R2 Misses (24h)" value={formatNumber(data.systemHealth.r2Misses24h)} note="from site_events.r2_miss" />
        <OverviewCard title="Invite Failures (24h)" value={formatNumber(data.systemHealth.inviteFailures24h)} note="from access_invite_logs.failed" />
        <OverviewCard title="Telemetry Events (24h)" value={formatNumber(data.systemHealth.telemetryEvents24h)} note="all recorded site_events" />
      </div>
    </section>
  );
}
