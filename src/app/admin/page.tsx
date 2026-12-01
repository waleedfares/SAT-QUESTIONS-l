"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { pb, AdminStats, AppUser, ActivationCode, LibraryFile, isAdminAuth } from "@/lib/pocketbase";
import { formatBytes, formatDate, fileIcon } from "@/lib/utils";
import { useToast } from "@/components/Toast";
import CodesTab from "@/components/admin/CodesTab";
import UsersTab from "@/components/admin/UsersTab";
import FilesTab from "@/components/admin/FilesTab";

type Tab = "codes" | "users" | "files";

export default function AdminPage() {
  const router = useRouter();
  const toast = useToast();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [tab, setTab] = useState<Tab>("codes");
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const refreshStats = useCallback(async () => {
    try {
      const res = await fetch(`${pb.baseURL}/api/admin-stats`, {
        headers: { Authorization: pb.authStore.token },
      });
      if (res.ok) setStats(await res.json());
    } catch {}
  }, []);

  useEffect(() => {
    if (isAdminAuth()) {
      setAuthed(true);
      refreshStats();
    } else {
      setAuthed(false);
    }
  }, [refreshStats, refreshKey]);

  const superLogin = async () => {
    setLoggingIn(true);
    try {
      // Works for both new (superusers) and older (admins) collections
      try {
        await pb.collection("_superusers").authWithPassword(email, password);
      } catch {
        await pb.collection("users").authWithPassword(email, password);
      }
      if (!isAdminAuth()) {
        toast("This account is not a superuser.", "error");
        pb.authStore.clear();
        setLoggingIn(false);
        return;
      }
      setAuthed(true);
      refreshStats();
      toast("Welcome, admin!", "success");
    } catch {
      toast("Invalid credentials", "error");
    } finally {
      setLoggingIn(false);
    }
  };

  const logout = () => {
    pb.authStore.clear();
    setAuthed(false);
    router.push("/");
  };

  if (authed === null) {
    return (
      <main className="flex min-h-screen items-center justify-center text-gray-500 animate-pulse">
        Loading…
      </main>
    );
  }

  if (!authed) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="card w-full max-w-sm space-y-4">
          <div className="text-center space-y-1">
            <div className="text-3xl">🔐</div>
            <h1 className="text-xl font-bold text-white">Admin Login</h1>
            <p className="text-xs text-gray-500">PocketBase superuser credentials</p>
          </div>
          <input
            className="input"
            type="email"
            placeholder="Admin email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
          />
          <input
            className="input"
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && superLogin()}
            autoComplete="current-password"
          />
          <button onClick={superLogin} className="btn-primary w-full" disabled={loggingIn}>
            {loggingIn ? "Signing in…" : "Sign in"}
          </button>
        </div>
      </main>
    );
  }

  const statCards = [
    { label: "Total Codes", value: stats?.totalCodes ?? "–" },
    { label: "Unused", value: stats?.unused ?? "–" },
    { label: "Used / Expired", value: stats?.used ?? "–" },
    { label: "Total Users", value: stats?.totalUsers ?? "–" },
    { label: "Active Users", value: stats?.activeUsers ?? "–" },
    { label: "Total Files", value: stats?.totalFiles ?? "–" },
    { label: "Storage Used", value: stats ? formatBytes(stats.storageUsed) : "–" },
  ];

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-white">🛠️ Admin Dashboard</h1>
        <button onClick={logout} className="btn-secondary !px-4 !py-2 text-xs">
          Logout
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mb-6">
        {statCards.map((s) => (
          <div key={s.label} className="rounded-xl border border-ink-700 bg-ink-900/80 p-3 text-center">
            <div className="text-lg font-bold text-white truncate">{s.value}</div>
            <div className="text-[10px] uppercase tracking-wide text-gray-500">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-4">
        {(["codes", "users", "files"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold capitalize transition ${
              tab === t
                ? "bg-accent text-white"
                : "border border-ink-600 bg-ink-800 text-gray-300 hover:bg-ink-700"
            }`}
          >
            {t}
          </button>
        ))}
        <button
          onClick={() => setRefreshKey((k) => k + 1)}
          className="ml-auto rounded-xl border border-ink-600 bg-ink-800 px-3 py-2 text-xs text-gray-300 hover:bg-ink-700"
          title="Refresh"
        >
          ⟳ Refresh
        </button>
      </div>

      {tab === "codes" && <CodesTab onRefresh={refreshStats} />}
      {tab === "users" && <UsersTab onRefresh={refreshStats} />}
      {tab === "files" && <FilesTab onRefresh={refreshStats} />}
    </main>
  );
}
