"use client";

import PocketBase from "pocketbase";

const PB_URL =
  process.env.NEXT_PUBLIC_POCKETBASE_URL ||
  (typeof window !== "undefined" ? `${window.location.origin}` : "http://localhost:8090");

export const pb = new PocketBase(PB_URL);

// Types
export interface AppUser {
  id: string;
  email: string;
  name: string;
  avatar: string;
  is_active: boolean;
  activated_at: string;
  activated_with_code: string;
  created: string;
  updated: string;
  lastLogin?: string;
}

export interface ActivationCode {
  id: string;
  code_hash: string;
  code_preview: string;
  label: string;
  status: "unused" | "used";
  used_by: string;
  used_by_email: string;
  used_at: string;
  created: string;
  expand?: { used_by?: { name: string; email: string; avatar: string } };
}

export interface LibraryFile {
  id: string;
  title: string;
  file: string;
  size: number;
  created: string;
}

export interface AdminStats {
  totalCodes: number;
  unused: number;
  used: number;
  totalUsers: number;
  activeUsers: number;
  totalFiles: number;
  storageUsed: number;
}

export function isAdminAuth(): boolean {
  try {
    // pb.authStore has isAdmin() helper in newer SDK versions
    const anyPb = pb as unknown as { authStore: { isAdmin?: () => boolean } };
    if (typeof anyPb.authStore.isAdmin === "function") return anyPb.authStore.isAdmin();
    const rec = pb.authStore.record as unknown as { collectionName?: string } | null;
    return !!rec && rec.collectionName === "_superusers";
  } catch {
    return false;
  }
}
