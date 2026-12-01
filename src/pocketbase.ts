import PocketBase, { ClientResponseError, LocalAuthStore, type RecordModel } from 'pocketbase';

const baseURL = import.meta.env.VITE_POCKETBASE_URL || 'https://16-171-33-183.sslip.io';

export const buyerPB = new PocketBase(baseURL, new LocalAuthStore('questions-buyer'));
export const adminPB = new PocketBase(baseURL, new LocalAuthStore('questions-admin'));
buyerPB.autoCancellation(false);
adminPB.autoCancellation(false);

export interface Buyer extends RecordModel {
  name: string;
  email: string;
  avatar: string;
  is_active: boolean;
  activated_with_code: string;
}

export interface LibraryFile extends RecordModel {
  title: string;
  file: string;
  size: number;
  created: string;
}

export interface ActivationCode extends RecordModel {
  code_preview: string;
  status: 'unused' | 'used';
  label: string;
  used_by: string;
  used_by_email: string;
  used_by_name: string;
  used_by_avatar: string;
  used_at: string;
  expand?: { used_by?: Buyer };
}

export function errorMessage(error: unknown, fallback: string) {
  if (error instanceof ClientResponseError) {
    if (typeof error.response.error === 'string') return error.response.error;
    const fileError = error.response.data?.file?.message;
    if (typeof fileError === 'string') return fileError;
    if (error.status && typeof error.response.message === 'string') return error.response.message;
  }
  return fallback;
}

export async function openFile(pb: PocketBase, file: LibraryFile, download: boolean) {
  const tab = download ? null : window.open('about:blank', '_blank');
  if (!download && !tab) throw new Error('The browser blocked the preview tab.');
  if (tab) tab.opener = null;
  try {
    const token = await pb.files.getToken();
    const url = pb.files.getURL(file, file.file, { token, ...(download && { download: true }) });
    if (tab) {
      tab.location.replace(url);
    } else {
      const link = document.createElement('a');
      link.href = url;
      link.click();
    }
  } catch (error) {
    tab?.close();
    throw error;
  }
}
