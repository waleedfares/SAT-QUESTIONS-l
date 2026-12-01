export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(n >= 100 || i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatDate(iso?: string): string {
  if (!iso) return "-";
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "-";
  }
}

export function fileIcon(title: string): string {
  const ext = title.split(".").pop()?.toLowerCase() || "";
  if (ext === "pdf") return "📕";
  if (["jpg", "jpeg", "png"].includes(ext)) return "🖼️";
  if (ext === "docx") return "📘";
  if (ext === "zip") return "🗜️";
  return "📄";
}
