"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { pb, ActivationCode } from "@/lib/pocketbase";
import { formatDate } from "@/lib/utils";
import { useToast } from "@/components/Toast";

type Filter = "all" | "unused" | "used";

export default function CodesTab({ onRefresh }: { onRefresh: () => void }) {
  const toast = useToast();
  const [label, setLabel] = useState("");
  const [generating, setGenerating] = useState(false);
  const [freshCodes, setFreshCodes] = useState<string[]>([]);
  const [codes, setCodes] = useState<ActivationCode[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await pb.collection("activation_codes").getList(1, 500, {
        sort: "-created",
        expand: "used_by",
      });
      setCodes(res.items as unknown as ActivationCode[]);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const generate = async (count: number) => {
    setGenerating(true);
    try {
      const res = await fetch(`${pb.baseURL}/api/generate-codes`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: pb.authStore.token,
        },
        body: JSON.stringify({ count, label }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Generation failed", "error");
        return;
      }
      setFreshCodes(data.codes);
      toast(`Generated ${data.codes.length} code(s)`, "success");
      await load();
      onRefresh();
    } catch {
      toast("Network error", "error");
    } finally {
      setGenerating(false);
    }
  };

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${what} copied!`, "success");
    } catch {
      toast("Copy failed", "error");
    }
  };

  const removeCode = async (c: ActivationCode) => {
    if (!confirm(`Delete code ${c.code_preview} (label: ${c.label || "none"})?`)) return;
    try {
      await pb.collection("activation_codes").delete(c.id);
      toast("Code deleted", "success");
      await load();
      onRefresh();
    } catch {
      toast("Delete failed", "error");
    }
  };

  const deactivateLinkedUser = async (c: ActivationCode) => {
    if (!c.used_by) return;
    try {
      const res = await fetch(`${pb.baseURL}/api/admin-action`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: pb.authStore.token,
        },
        body: JSON.stringify({ action: "deactivate-by-code", id: c.id }),
      });
      if (res.ok) {
        toast("Linked user deactivated", "success");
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
    return codes.filter((c) => {
      if (filter === "unused" && c.status !== "unused") return false;
      if (filter === "used" && c.status !== "used") return false;
      if (!q) return true;
      return (
        (c.label || "").toLowerCase().includes(q) ||
        (c.used_by_email || "").toLowerCase().includes(q) ||
        c.code_preview.toLowerCase().includes(q) ||
        (c.expand?.used_by?.name || "").toLowerCase().includes(q)
      );
    });
  }, [codes, filter, search]);

  return (
    <div className="space-y-4">
      {/* Generate section */}
      <div className="card space-y-3">
        <div className="font-semibold text-white">Generate codes</div>
        <input
          className="input"
          placeholder="Label (optional) e.g. Ahmad - paid 1 Dec"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={300}
        />
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={generating} onClick={() => generate(1)}>Generate 1</button>
          <button className="btn-primary" disabled={generating} onClick={() => generate(10)}>Generate 10</button>
          <button className="btn-primary" disabled={generating} onClick={() => generate(50)}>Generate 50</button>
        </div>

        {freshCodes.length > 0 && (
          <div className="rounded-xl border border-emerald-700/40 bg-emerald-950/30 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-emerald-300">
                New codes — shown ONLY once. Copy now!
              </span>
              <button
                className="text-xs font-semibold text-emerald-300 underline"
                onClick={() => copy(freshCodes.join("\n"), "All codes")}
              >
                Copy All
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {freshCodes.map((c) => (
                <button
                  key={c}
                  onClick={() => copy(c, c)}
                  className="rounded-lg bg-ink-800 border border-ink-600 px-2 py-1.5 font-mono text-sm text-emerald-200 hover:border-emerald-600 transition text-center"
                  title="Click to copy"
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Filter + search */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="input !w-56"
          placeholder="Search label / email / code…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {(["all", "unused", "used"] as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
              filter === f ? "bg-accent text-white" : "border border-ink-600 bg-ink-800 text-gray-300"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="card !p-0 overflow-x-auto">
        <table className="w-full text-sm min-w-[760px]">
          <thead>
            <tr className="border-b border-ink-700 text-left text-xs uppercase tracking-wide text-gray-500">
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Label</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Linked To</th>
              <th className="px-4 py-3">Used At</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-gray-500 animate-pulse">Loading…</td></tr>
            )}
            {!loading && filtered.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-gray-500">No codes match</td></tr>
            )}
            {filtered.map((c) => (
              <tr key={c.id} className="border-b border-ink-800 hover:bg-ink-850/50">
                <td className="px-4 py-3 font-mono text-gray-200">{c.code_preview}</td>
                <td className="px-4 py-3 text-gray-400 max-w-[180px] truncate">{c.label || "–"}</td>
                <td className="px-4 py-3">
                  {c.status === "unused" ? (
                    <span className="badge bg-emerald-900/60 text-emerald-300">Unused</span>
                  ) : (
                    <span className="badge bg-gray-800 text-gray-400 border border-red-900/40">Used</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {c.used_by ? (
                    <div className="flex flex-col">
                      <span className="text-gray-200">{c.expand?.used_by?.name || c.used_by_email || "user"}</span>
                      <span className="text-xs text-gray-500">{c.used_by_email}</span>
                    </div>
                  ) : (
                    <span className="text-gray-600">–</span>
                  )}
                </td>
                <td className="px-4 py-3 text-gray-400 text-xs">{formatDate(c.used_at)}</td>
                <td className="px-4 py-3 text-gray-400 text-xs">{formatDate(c.created)}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    {c.used_by && (
                      <button
                        onClick={() => deactivateLinkedUser(c)}
                        className="text-xs text-amber-300 hover:underline"
                      >
                        Deactivate user
                      </button>
                    )}
                    <button
                      onClick={() => removeCode(c)}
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
