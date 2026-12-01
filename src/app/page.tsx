"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { pb, AppUser, LibraryFile } from "@/lib/pocketbase";
import { formatBytes, formatDate, fileIcon } from "@/lib/utils";
import { useToast } from "@/components/Toast";

type AuthState = "loading" | "loggedOut" | "notActive" | "active";

export default function Home() {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState<AuthState>("loading");
  const [user, setUser] = useState<AppUser | null>(null);
  const [code, setCode] = useState("");
  const [activating, setActivating] = useState(false);
  const [files, setFiles] = useState<LibraryFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const checkAuth = async () => {
      if (pb.authStore.isValid) {
        const rec = pb.authStore.record as unknown as AppUser;
        setUser(rec);
        // refresh from server in case activation happened elsewhere
        try {
          const fresh = await pb.collection("users").getOne(rec.id);
          const u = fresh as unknown as AppUser;
          setUser(u);
          if (u.is_active) {
            setState("active");
            await loadFiles();
          } else {
            setState("notActive");
          }
        } catch {
          if (rec.is_active) {
            setState("active");
            await loadFiles();
          } else {
            setState("notActive");
          }
        }
      } else {
        setState("loggedOut");
      }
    };
    checkAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadFiles = async () => {
    setLoadingFiles(true);
    try {
      const res = await pb.collection("library_files").getList(1, 200, {
        sort: "-created",
      });
      setFiles(res.items as unknown as LibraryFile[]);
    } catch {
      setFiles([]);
    } finally {
      setLoadingFiles(false);
    }
  };

  const loginWithGoogle = async () => {
    try {
      await pb.collection("users").authWithOAuth2({ provider: "google" });
      const rec = pb.authStore.record as unknown as AppUser;
      setUser(rec);
      if (rec.is_active) {
        setState("active");
        await loadFiles();
      } else {
        setState("notActive");
      }
    } catch (err) {
      console.error(err);
      toast("Login failed. Please try again.", "error");
    }
  };

  const activate = async () => {
    const clean = code.trim().toUpperCase();
    if (clean.length !== 8) {
      toast("Code must be 8 characters", "error");
      return;
    }
    setActivating(true);
    try {
      const res = await fetch(`${pb.baseURL}/api/activate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: pb.authStore.token,
        },
        body: JSON.stringify({ code: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Activation failed", "error");
        setActivating(false);
        return;
      }
      toast("Activated!", "success");
      setCode("");
      const fresh = (await pb.collection("users").getOne(user!.id)) as unknown as AppUser;
      setUser(fresh);
      setState("active");
      await loadFiles();
    } catch {
      toast("Network error. Try again.", "error");
    } finally {
      setActivating(false);
    }
  };

  const logout = () => {
    pb.authStore.clear();
    setUser(null);
    setState("loggedOut");
    setFiles([]);
  };

  const download = async (file: LibraryFile) => {
    try {
      // Protected files require a short-lived file token
      const token = await pb.files.getToken();
      const url = pb.files.getURL(
        { collectionId: "library_files", id: file.id } as never,
        file.file,
        { token }
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = file.title;
      a.target = "_blank";
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      toast("Could not get download link", "error");
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => f.title.toLowerCase().includes(q));
  }, [files, search]);

  // ---------- RENDER ----------

  if (state === "loading") {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <div className="text-gray-500 animate-pulse">Loading…</div>
      </main>
    );
  }

  if (state === "loggedOut") {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="card w-full max-w-sm text-center space-y-6">
          <div className="space-y-2">
            <div className="mx-auto mb-2 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/15 text-3xl">
              📚
            </div>
            <h1 className="text-2xl font-bold text-white">Questions Library</h1>
            <p className="text-sm text-gray-400">
              Your premium question files, all in one place.
            </p>
          </div>
          <button onClick={loginWithGoogle} className="btn-primary w-full">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.26 2C7.06 2 3 6.03 3 12c0 5.81 4.9 10 10.13 10 5.03 0 8.72-3.44 8.72-8.62 0-1.18-.15-1.83-.5-2.28z" fill="#4285F4"/>
            </svg>
            Login with Google
          </button>
          <p className="text-xs text-gray-600">
            After payment, you receive an activation code on WhatsApp.
          </p>
        </div>
      </main>
    );
  }

  const activeBadge = (active: boolean) =>
    active ? (
      <span className="badge bg-emerald-900/60 text-emerald-300 border border-emerald-700/50">● Active</span>
    ) : (
      <span className="badge bg-red-900/60 text-red-300 border border-red-700/50">● NOT Active</span>
    );

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-4 py-8">
      {/* Header / profile */}
      <div className="card mb-6 flex flex-col sm:flex-row sm:items-center gap-4">
        {user?.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.avatar} alt="" className="h-12 w-12 rounded-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-ink-700 text-lg font-bold text-gray-300">
            {(user?.name || user?.email || "?")[0]?.toUpperCase()}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-white truncate">{user?.name || "User"}</span>
            {activeBadge(!!user?.is_active)}
          </div>
          <div className="text-sm text-gray-500 truncate">{user?.email}</div>
        </div>
        <button onClick={logout} className="btn-secondary !px-4 !py-2 text-xs">
          Logout
        </button>
      </div>

      {state === "notActive" && (
        <div className="card space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-white">Activate your account</h2>
            <p className="text-sm text-gray-400 mt-1">
              Enter the 8-character activation code you received after payment.
            </p>
          </div>
          <input
            className="input text-center font-mono text-lg tracking-[0.4em] uppercase"
            placeholder="A9K2QX7M"
            maxLength={8}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            onKeyDown={(e) => e.key === "Enter" && activate()}
            disabled={activating}
          />
          <button onClick={activate} className="btn-primary w-full" disabled={activating || code.length !== 8}>
            {activating ? "Activating…" : "Activate"}
          </button>
          <p className="text-xs text-gray-600 text-center">
            A code works only once, and only on this Google account.
          </p>
        </div>
      )}

      {state === "active" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-white">File Library</h2>
            <input
              className="input !w-48 sm:!w-64"
              placeholder="Search files…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {loadingFiles ? (
            <div className="card text-center text-gray-500 animate-pulse">Loading files…</div>
          ) : filtered.length === 0 ? (
            <div className="card text-center space-y-2 py-12">
              <div className="text-4xl">🗂️</div>
              <div className="font-medium text-gray-300">No files yet</div>
              <p className="text-sm text-gray-500">
                Files will appear here as soon as they are uploaded.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {filtered.map((f) => (
                <li key={f.id} className="card !p-4 flex items-center gap-3">
                  <div className="text-2xl">{fileIcon(f.title)}</div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-gray-100 truncate">{f.title}</div>
                    <div className="text-xs text-gray-500">
                      {formatBytes(f.size)} · {formatDate(f.created)}
                    </div>
                  </div>
                  <button onClick={() => download(f)} className="btn-secondary !px-4 !py-2 text-xs">
                    View / Download
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </main>
  );
}
