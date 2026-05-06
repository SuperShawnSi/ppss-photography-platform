"use client";

import { useCallback, useEffect, useState } from "react";

type InviteStatus = "active" | "revoked" | "expired" | "exhausted";

type AccessInviteItem = {
  id: string;
  label: string | null;
  inviteUrl: string | null;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  status: InviteStatus;
};

type AccessInviteUsageItem = {
  id: number;
  usedAt: string;
  nextPath: string | null;
  requestIp: string | null;
};

const STATUS_LABEL: Record<InviteStatus, string> = {
  active: "Active",
  revoked: "Revoked",
  expired: "Expired",
  exhausted: "Used Up",
};

const STATUS_CLASS: Record<InviteStatus, string> = {
  active: "border-emerald-300 bg-emerald-50 text-emerald-700",
  revoked: "border-gray-300 bg-gray-100 text-gray-700",
  expired: "border-amber-300 bg-amber-50 text-amber-700",
  exhausted: "border-slate-300 bg-slate-100 text-slate-700",
};

function formatDateTimeParts(value: string | null) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return {
    date: parsed.toLocaleDateString(),
    time: parsed.toLocaleTimeString(),
  };
}

export function AccessInviteManager() {
  const [invites, setInvites] = useState<AccessInviteItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [expiresInHours, setExpiresInHours] = useState(72);
  const [maxUses, setMaxUses] = useState(3);
  const [latestInviteUrl, setLatestInviteUrl] = useState<string | null>(null);
  const [pendingInviteId, setPendingInviteId] = useState<string | null>(null);
  const [usageTargetInvite, setUsageTargetInvite] = useState<AccessInviteItem | null>(null);
  const [usageRows, setUsageRows] = useState<AccessInviteUsageItem[]>([]);
  const [isUsageLoading, setIsUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState<string | null>(null);

  const loadInvites = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const response = await fetch("/api/admin/access-invites", { method: "GET" });
      const payload = (await response.json()) as {
        items?: AccessInviteItem[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "FAILED_TO_LOAD");
      }
      setInvites(payload.items ?? []);
    } catch {
      setErrorMessage("Failed to load invite links.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInvites();
  }, [loadInvites]);

  const onCreateInvite = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setIsSubmitting(true);
      setErrorMessage(null);
      try {
        const response = await fetch("/api/admin/access-invites", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            label,
            expiresInHours,
            maxUses,
          }),
        });
        const payload = (await response.json()) as {
          invite?: AccessInviteItem;
          inviteUrl?: string;
          error?: string;
        };
        if (!response.ok || !payload.invite || !payload.inviteUrl) {
          throw new Error(payload.error ?? "FAILED_TO_CREATE");
        }
        setLatestInviteUrl(payload.inviteUrl);
        setLabel("");
        setInvites((current) => [payload.invite!, ...current]);
      } catch {
        setErrorMessage("Failed to create invite link.");
      } finally {
        setIsSubmitting(false);
      }
    },
    [expiresInHours, label, maxUses],
  );

  const onToggleInvite = useCallback(async (invite: AccessInviteItem) => {
    const action = invite.status === "revoked" ? "activate" : "revoke";
    setErrorMessage(null);
    setPendingInviteId(invite.id);
    try {
      const response = await fetch(`/api/admin/access-invites/${invite.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action }),
      });
      const payload = (await response.json()) as {
        invite?: AccessInviteItem;
        error?: string;
      };
      if (!response.ok || !payload.invite) {
        throw new Error(payload.error ?? "FAILED_TO_UPDATE");
      }
      setInvites((current) => current.map((item) => (item.id === payload.invite!.id ? payload.invite! : item)));
    } catch {
      setErrorMessage("Failed to update invite state.");
    } finally {
      setPendingInviteId(null);
    }
  }, []);

  const onCopyInvite = useCallback(async (invite: AccessInviteItem) => {
    if (!invite.inviteUrl) {
      setErrorMessage("This invite was created before persistent links were enabled. Create a new invite instead.");
      return;
    }
    try {
      await navigator.clipboard.writeText(invite.inviteUrl);
    } catch {
      setErrorMessage("Failed to copy invite URL.");
    }
  }, []);

  const onDeleteInvite = useCallback(async (invite: AccessInviteItem) => {
    const confirmed = window.confirm("Delete this invite permanently? This action cannot be undone.");
    if (!confirmed) return;

    setErrorMessage(null);
    setPendingInviteId(invite.id);
    try {
      const response = await fetch(`/api/admin/access-invites/${invite.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error ?? "FAILED_TO_DELETE");
      }
      setInvites((current) => current.filter((item) => item.id !== invite.id));
      if (latestInviteUrl && latestInviteUrl === invite.inviteUrl) {
        setLatestInviteUrl(null);
      }
    } catch {
      setErrorMessage("Failed to delete invite link.");
    } finally {
      setPendingInviteId(null);
    }
  }, [latestInviteUrl]);

  const onCopyLatestInvite = useCallback(async () => {
    if (!latestInviteUrl) return;
    try {
      await navigator.clipboard.writeText(latestInviteUrl);
    } catch {
      setErrorMessage("Failed to copy invite URL.");
    }
  }, [latestInviteUrl]);

  const closeUsageModal = useCallback(() => {
    setUsageTargetInvite(null);
    setUsageRows([]);
    setIsUsageLoading(false);
    setUsageError(null);
  }, []);

  const onOpenUsage = useCallback(async (invite: AccessInviteItem) => {
    setUsageTargetInvite(invite);
    setUsageRows([]);
    setUsageError(null);
    setIsUsageLoading(true);
    try {
      const response = await fetch(`/api/admin/access-invites/${invite.id}/usage?limit=100`, {
        method: "GET",
      });
      const payload = (await response.json()) as {
        items?: AccessInviteUsageItem[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "FAILED_TO_LOAD_USAGE");
      }
      setUsageRows(payload.items ?? []);
    } catch {
      setUsageError("Failed to load usage details.");
    } finally {
      setIsUsageLoading(false);
    }
  }, []);

  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-gray-900">Interview Access Links</h1>
        <p className="mt-2 text-sm text-gray-600">
          Generate time-limited links for interviewers without sharing your global gate key.
        </p>
      </header>

      <form onSubmit={onCreateInvite} className="rounded-lg border border-gray-200 bg-gray-50 p-4">
        <div className="grid gap-4 md:grid-cols-3">
          <label className="space-y-1 text-sm text-gray-700">
            <span>Label (optional)</span>
            <input
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
              placeholder="e.g. ByteDance FE interviewer"
              maxLength={80}
            />
          </label>
          <label className="space-y-1 text-sm text-gray-700">
            <span>Expires in (hours)</span>
            <input
              type="number"
              min={1}
              max={336}
              step={1}
              value={expiresInHours}
              onChange={(event) => setExpiresInHours(Number(event.target.value))}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
          </label>
          <label className="space-y-1 text-sm text-gray-700">
            <span>Max uses</span>
            <input
              type="number"
              min={1}
              max={20}
              step={1}
              value={maxUses}
              onChange={(event) => setMaxUses(Number(event.target.value))}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center rounded-full bg-gray-900 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Creating..." : "Create Link"}
          </button>
          <span className="text-xs text-gray-500">Default max uses is 3 to avoid accidental one-time exhaustion.</span>
        </div>
      </form>

      {latestInviteUrl ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Latest Invite URL</p>
          <p className="mt-2 break-all font-mono text-xs text-emerald-900">{latestInviteUrl}</p>
          <button
            type="button"
            onClick={onCopyLatestInvite}
            className="mt-3 inline-flex items-center rounded-full border border-emerald-300 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
          >
            Copy URL
          </button>
        </div>
      ) : null}

      {errorMessage ? <p className="text-sm text-red-600">{errorMessage}</p> : null}

      <div className="rounded-lg border border-gray-200">
        <table className="w-full table-fixed divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="w-[24%] px-4 py-3 text-left font-medium text-gray-600">Label</th>
              <th className="w-[22%] px-4 py-3 text-left font-medium text-gray-600">Usage</th>
              <th className="w-[20%] px-4 py-3 text-left font-medium text-gray-600">Expires</th>
              <th className="w-[12%] px-4 py-3 text-left font-medium text-gray-600">Status</th>
              <th className="w-[22%] px-4 py-3 text-left font-medium text-gray-600">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 bg-white">
            {isLoading ? (
              <tr>
                <td className="px-4 py-6 text-gray-500" colSpan={5}>
                  Loading invite links...
                </td>
              </tr>
            ) : invites.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-gray-500" colSpan={5}>
                  No invite links yet.
                </td>
              </tr>
            ) : (
              invites.map((invite) => (
                <tr key={invite.id}>
                  <td className="px-4 py-3">
                    {(() => {
                      const createdAt = formatDateTimeParts(invite.createdAt);
                      return (
                        <>
                          <p className="break-words font-medium text-gray-900">{invite.label || "Untitled invite"}</p>
                          <p className="mt-1 text-xs text-gray-500">
                            {createdAt ? (
                              <span className="inline-flex flex-col leading-tight">
                                <span>{createdAt.date}</span>
                                <span>{createdAt.time}</span>
                              </span>
                            ) : (
                              "Created —"
                            )}
                          </p>
                        </>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-3 align-top text-gray-700">
                    <button
                      type="button"
                      onClick={() => void onOpenUsage(invite)}
                      className="inline-flex items-center rounded-full border border-gray-300 px-3 py-1.5 font-mono text-[11px] font-medium tracking-[0.08em] text-gray-700 transition hover:bg-gray-100"
                    >
                      {invite.usedCount} / {invite.maxUses}
                    </button>
                    <p className="mt-1 text-xs text-gray-500">View usage details</p>
                  </td>
                  <td className="px-4 py-3 align-top text-gray-700">
                    {(() => {
                      const expiresAt = formatDateTimeParts(invite.expiresAt);
                      if (!expiresAt) return "—";
                      return (
                        <span className="inline-flex flex-col leading-tight">
                          <span>{expiresAt.date}</span>
                          <span className="mt-1 text-xs text-gray-500">{expiresAt.time}</span>
                        </span>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_CLASS[invite.status]}`}>
                      {STATUS_LABEL[invite.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => void onCopyInvite(invite)}
                        disabled={!invite.inviteUrl || pendingInviteId === invite.id}
                        className="inline-flex h-8 w-full items-center justify-center rounded-full border border-gray-300 px-2.5 text-[11px] font-medium text-gray-700 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Copy
                      </button>
                      <button
                        type="button"
                        onClick={() => void onToggleInvite(invite)}
                        disabled={pendingInviteId === invite.id}
                        className="inline-flex h-8 w-full items-center justify-center rounded-full border border-gray-300 px-2.5 text-[11px] font-medium text-gray-700 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {invite.status === "revoked" ? "Activate" : "Revoke"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteInvite(invite)}
                        disabled={pendingInviteId === invite.id}
                        className="col-span-2 inline-flex h-8 w-full items-center justify-center rounded-full border border-red-300 px-2.5 text-[11px] font-medium text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {usageTargetInvite ? (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close usage details modal"
            onClick={closeUsageModal}
            className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
          />
          <div className="relative z-10 w-full max-w-xl rounded-xl border border-gray-200 bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Usage Details</h2>
                <p className="text-xs text-gray-500">
                  {usageTargetInvite.label || "Untitled invite"} · {usageTargetInvite.usedCount} / {usageTargetInvite.maxUses}
                </p>
              </div>
              <button
                type="button"
                onClick={closeUsageModal}
                className="rounded border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
              >
                Close
              </button>
            </div>

            {isUsageLoading ? (
              <p className="text-sm text-gray-500">Loading usage records...</p>
            ) : usageError ? (
              <p className="text-sm text-red-600">{usageError}</p>
            ) : usageRows.length === 0 ? (
              <p className="text-sm text-gray-500">No usage records yet.</p>
            ) : (
              <div className="max-h-[52vh] overflow-y-auto rounded-lg border border-gray-200">
                <table className="w-full divide-y divide-gray-200 text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">Time</th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">Next Path</th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {usageRows.map((row) => {
                      const usedAt = formatDateTimeParts(row.usedAt);
                      return (
                        <tr key={row.id}>
                          <td className="px-3 py-2 text-gray-700">
                            {usedAt ? (
                              <span className="inline-flex flex-col leading-tight">
                                <span>{usedAt.date}</span>
                                <span className="text-xs text-gray-500">{usedAt.time}</span>
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="px-3 py-2 text-gray-700">{row.nextPath || "/"}</td>
                          <td className="px-3 py-2 font-mono text-xs text-gray-500">{row.requestIp || "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
