"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { pb, AppUser } from "@/lib/pocketbase";
import { formatDate } from "@/lib/utils";
import { useToast } from "@/components/Toast";

export default function UsersTab({ onRefresh }: { onRefresh: () => void }) {
  const toast = useToast();
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await pb.collection("users").getList(1, 500, { sort: "-created" });
      setUsers(res.items as unknown as AppUser[]);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const adminAction = async (action: string, id: string, confirmMsg?: string) => {
    if (confirmMsg && !confirm(confirmMsg)) return;
    try {
      const res = await fetch(`${pb.baseURL}/api/admin-action`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: pb.authStore.token,
        },
        body: JSON.stringify({ action, id }),
      });
      if (res.ok) {
        toast("Done", "success");
        await load();
        onRefresh();
      } else {
        const d = await res.json();
        toast(d.error || "Failed", "error");
      }
    } catch {
      toast("Network error", "error");
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.name || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q)
    );
  }, [users, search]);

  return (
    <div className="space-y-4">
      <input
        className="input !w-64"
        placeholder="Search name / email…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <div className="card !p-0 overflow-x-auto">
        <table className="w-full text-sm min-w-[760px]">
          <thead>
            <tr className="border-b border-ink-700 text-left text-xs uppercase tracking-wide text-gray-500">
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Activated At</th>
              <th className="px-4 py-3">Joined</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-500 animate-pulse">Loading…</td></tr>
            )}
            {!loading && filtered.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-500">No users</td></tr>
            )}
            {filtered.map((u) => (
              <tr key={u.id} className="border-b border-ink-800 hover:bg-ink-850/50">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    {u.avatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={u.avatar} alt="" className="h-8 w-8 rounded-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-700 text-xs text-gray-300">
                        {(u.name || u.email || "?")[0]?.toUpperCase()}
                      </div>
                    )}
                    <div className="flex flex-col min-w-0">
                      <span className="text-gray-200 truncate">{u.name || "–"}</span>
                      <span className="text-xs text-gray-500 truncate">{u.email}</span>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  {u.is_active ? (
                    <span className="badge bg-emerald-900/60 text-emerald-300">Active</span>
                  ) : (
                    <span className="badge bg-red-900/60 text-red-300">Not Active</span>
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-gray-400">
                  {u.activated_with_code ? "****" + (u.activated_with_code || "").slice(-2) : "–"}
                </td>
                <td className="px-4 py-3 text-xs text-gray-400">{formatDate(u.activated_at)}</td>
                <td className="px-4 py-3 text-xs text-gray-400">{formatDate(u.created)}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-2">
                    {u.is_active ? (
                      <button
                        onClick={() => adminAction("deactivate", u.id, `Deactivate ${u.email}? They will lose file access.`)}
                        className="text-xs text-amber-300 hover:underline"
                      >
                        Deactivate
                      </button>
                    ) : (
                      <button
                        onClick={() => adminAction("reactivate", u.id, `Reactivate ${u.email} without a code?`)}
                        className="text-xs text-emerald-300 hover:underline"
                      >
                        Reactivate
                      </button>
                    )}
                    <button
                      onClick={() => adminAction("delete-user", u.id, `Delete user ${u.email}? This cannot be undone.`)}
                      className="text-xs text-red-400 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
