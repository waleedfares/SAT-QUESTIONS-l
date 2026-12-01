import PocketBase, { ClientResponseError, LocalAuthStore, type RecordModel } from 'pocketbase';

const baseURL = import.meta.env.VITE_POCKETBASE_URL || 'https://13-60-30-134.sslip.io';

export const buyerPB = new PocketBase(baseURL, new LocalAuthStore('questions-buyer'));
export const adminPB = new PocketBase(baseURL, new LocalAuthStore('questions-admin'));
buyerPB.autoCancellation(false);
adminPB.autoCancellation(false);

export interface Buyer extends RecordModel {
  name: string;
  email: string;
  avatar: string;
  is_active: boolean;
}

export interface LibraryFile extends RecordModel {
  title: string;
  file: string;
  size: number;
  created: string;
  r2_url?: string;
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
  if (download && pb === buyerPB && file.r2_url) {
    const current = await pb.collection<LibraryFile>('library_files').getOne(file.id, { fields: 'r2_url' });
    if (current.r2_url && /^https:\/\/pub-[a-f0-9]+\.r2\.dev\//i.test(current.r2_url)) {
      const link = document.createElement('a');
      link.href = current.r2_url;
      link.referrerPolicy = 'no-referrer';
      link.click();
      return;
    }
  }
  const tab = download ? null : window.open('about:blank', '_blank');
  if (!download && !tab) throw new Error('The browser blocked the preview tab.');
  if (tab) tab.opener = null;
  try {
    const token = await pb.files.getToken();
    const path = `/api/files/${file.collectionId}/${file.id}/${encodeURIComponent(file.file)}`;
    let content: Blob | undefined;
    await pb.send(path, {
      query: { token },
      fetch: async (url, options) => {
        const response = await fetch(url, { ...options, cache: 'no-store' });
        if (!response.ok) return response;
        content = await response.blob();
        return new Response(null, { status: 204 });
      },
    });
    if (!content) throw new Error('The server returned an empty file response.');
    const url = URL.createObjectURL(content);
    if (tab) {
      tab.location.replace(url);
      const check = window.setInterval(() => {
        if (!tab.closed) return;
        window.clearInterval(check);
        URL.revokeObjectURL(url);
      }, 2000);
    } else {
      const link = document.createElement('a');
      link.href = url;
      const extension = file.file.split('.').pop();
      link.download = extension && !file.title.toLowerCase().endsWith('.' + extension)
        ? `${file.title}.${extension}` : file.title;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  } catch (error) {
    tab?.close();
    throw error;
  }
}
