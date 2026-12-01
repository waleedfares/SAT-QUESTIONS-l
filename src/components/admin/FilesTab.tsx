"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { pb, LibraryFile } from "@/lib/pocketbase";
import { formatBytes, formatDate, fileIcon } from "@/lib/utils";
import { useToast } from "@/components/Toast";

const ACCEPT = ".pdf,.jpg,.jpeg,.png,.docx,.zip";
const MAX_MB = 200;

export default function FilesTab({ onRefresh }: { onRefresh: () => void }) {
  const toast = useToast();
  const [files, setFiles] = useState<LibraryFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await pb.collection("library_files").getList(1, 200, { sort: "-created" });
      setFiles(res.items as unknown as LibraryFile[]);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    for (const f of Array.from(list)) {
      if (f.size > MAX_MB * 1024 * 1024) {
        toast(`${f.name} exceeds ${MAX_MB} MB`, "error");
        continue;
      }
      setProgress(0);
      try {
        const form = new FormData();
        form.append("title", f.name);
        form.append("file", f);
        form.append("size", String(f.size));
        form.append("uploaded_by", "admin");
        const rec = await pb.collection("library_files").create(form, {
          onUploadProgress: (p: { loaded: number; total: number }) => {
            if (p.total) setProgress(Math.round((p.loaded / p.total) * 100));
          },
        });
        toast(`Uploaded: ${f.name}`, "success");
        await load();
        onRefresh();
      } catch (e) {
        console.error(e);
        toast(`Upload failed: ${f.name}`, "error");
      } finally {
        setProgress(null);
      }
    }
  };

  const removeFile = async (f: LibraryFile) => {
    if (!confirm(`Delete "${f.title}"? All active users will lose access to it.`)) return;
    try {
      await pb.collection("library_files").delete(f.id);
      toast("File deleted", "success");
      await load();
      onRefresh();
    } catch {
      toast("Delete failed", "error");
    }
  };

  const downloadAdmin = async (f: LibraryFile) => {
    try {
      const token = await pb.files.getToken();
      const url = pb.files.getURL(
        { collectionId: "library_files", id: f.id } as never,
        f.file,
        { token }
      );
      window.open(url, "_blank", "noopener");
    } catch {
      toast("Could not get download link", "error");
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-500">
        Files are private. Only Active users can see and download them.
      </p>

      {/* Drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={`card cursor-pointer text-center py-10 border-dashed transition ${
          dragOver ? "border-accent bg-accent/5" : "border-ink-600 hover:border-ink-600"
        }`}
      >
        <div className="text-3xl mb-2">📤</div>
        <div className="text-sm font-medium text-gray-300">
          Drag &amp; drop files here, or click to browse
        </div>
        <div className="text-xs text-gray-500 mt-1">
          .pdf, .jpg, .png, .docx, .zip · max {MAX_MB} MB
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
        {progress !== null && (
          <div className="mt-4 mx-auto max-w-xs">
            <div className="h-2 rounded-full bg-ink-700 overflow-hidden">
              <div className="h-full bg-accent transition-all" style={{ width: `${progress}%` }} />
            </div>
            <div className="text-xs text-gray-400 mt-1">{progress}%</div>
          </div>
        )}
      </div>

      {/* List */}
      <div className="card !p-0 overflow-x-auto">
        <table className="w-full text-sm min-w-[600px]">
          <thead>
            <tr className="border-b border-ink-700 text-left text-xs uppercase tracking-wide text-gray-500">
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Size</th>
              <th className="px-4 py-3">Uploaded At</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={4} className="px-4 py-6 text-center text-gray-500 animate-pulse">Loading…</td></tr>
            )}
            {!loading && files.length === 0 && (
              <tr><td colSpan={4} className="px-4 py-6 text-center text-gray-500">No files uploaded yet</td></tr>
            )}
            {files.map((f) => (
              <tr key={f.id} className="border-b border-ink-800 hover:bg-ink-850/50">
                <td className="px-4 py-3">
                  <span className="mr-2">{fileIcon(f.title)}</span>
                  <span className="text-gray-200">{f.title}</span>
                </td>
                <td className="px-4 py-3 text-gray-400 text-xs">{formatBytes(f.size)}</td>
                <td className="px-4 py-3 text-xs text-gray-400">{formatDate(f.created)}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-3">
                    <button onClick={() => downloadAdmin(f)} className="text-xs text-gray-300 hover:underline">
                      Download
                    </button>
                    <button onClick={() => removeFile(f)} className="text-xs text-red-400 hover:underline">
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
