import { useEffect, useState, type ReactNode } from 'react';
import { ClientResponseError, type default as PocketBase, type RecordModel } from 'pocketbase';
import { errorMessage, openFile, type LibraryFile } from './pocketbase';

export function useSession<T extends RecordModel>(pb: PocketBase, collection: string) {
  const [record, setRecord] = useState(() => pb.authStore.isValid ? pb.authStore.record as T | null : null);
  const [checking, setChecking] = useState(pb.authStore.isValid);
  useEffect(() => pb.authStore.onChange((_token, updated) => setRecord(updated as T | null), true), [pb]);
  useEffect(() => {
    let mounted = true;
    async function refresh() {
      if (!pb.authStore.isValid) {
        pb.authStore.clear();
        if (mounted) setChecking(false);
        return;
      }
      const token = pb.authStore.token;
      try {
        const refreshed = await pb.send<{ token: string; record: T }>(
          `/api/collections/${collection}/auth-refresh`, { method: 'POST' },
        );
        if (token === pb.authStore.token) pb.authStore.save(refreshed.token, refreshed.record);
      } catch (error) {
        if (token === pb.authStore.token && error instanceof ClientResponseError &&
            [401, 403, 404].includes(error.status)) pb.authStore.clear();
      } finally {
        if (mounted) setChecking(false);
      }
    }
    void refresh();
    window.addEventListener('focus', refresh);
    return () => {
      mounted = false;
      window.removeEventListener('focus', refresh);
    };
  }, [pb, collection]);
  return { record: record?.collectionName === collection ? record : null, checking };
}

export function useToast() {
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4800);
    return () => window.clearTimeout(id);
  }, [toast]);
  return {
    notify: (message: string, error = false) => setToast({ message, error }),
    toast: toast && (
      <div className={`toast ${toast.error ? 'toast-error' : ''}`} role={toast.error ? 'alert' : 'status'}>
        {toast.message}
      </div>
    ),
  };
}

export function Header({ admin = false, onLogout }: { admin?: boolean; onLogout?: () => void }) {
  return (
    <header className="site-header">
      <div className="shell flex items-center justify-between gap-4">
        <a className="brand" href={admin ? '/admin' : '/'}>
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <span>Questions Library</span>
        </a>
        {onLogout && <button className="btn btn-secondary btn-small" onClick={onLogout}>Log out</button>}
      </div>
    </header>
  );
}

export function Identity({ name, email, avatar }: { name: string; email: string; avatar: string }) {
  const [failedAvatar, setFailedAvatar] = useState('');
  const initials = (name || email || '?').trim().split(/\s+/).slice(0, 2)
    .map((part) => part[0]?.toUpperCase()).join('');
  return (
    <div className="identity">
      {/^https:\/\//i.test(avatar) && failedAvatar !== avatar ? (
        <img className="avatar" src={avatar} alt="" referrerPolicy="no-referrer" onError={() => setFailedAvatar(avatar)} />
      ) : <span className="avatar avatar-fallback" aria-hidden="true">{initials}</span>}
      <div className="min-w-0">
        <div className="identity-name">{name || email || 'Buyer'}</div>
        {name && email && <div className="muted text-sm break-all">{email}</div>}
      </div>
    </div>
  );
}

export function Status({ active }: { active: boolean }) {
  return <span className={`pill ${active ? 'pill-positive' : 'pill-negative'}`}><i />{active ? 'Active' : 'NOT Active'}</span>;
}

export function dateLabel(date: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(date.replace(' ', 'T')));
}

export function sizeLabel(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

export function FileList({ rows, pb, notify, onDelete, pending }: {
  rows: LibraryFile[];
  pb: PocketBase;
  notify: (message: string, error?: boolean) => void;
  onDelete?: (file: LibraryFile) => void;
  pending?: boolean;
}) {
  if (!rows.length) return <p className="empty">No files yet</p>;
  return (
    <ul className="file-list">
      {rows.map((file) => {
        const extension = file.file.split('.').pop()?.toUpperCase();
        async function open(download: boolean) {
          try {
            await openFile(pb, file, download);
          } catch (error) {
            const fallback = error instanceof Error && !(error instanceof ClientResponseError)
              ? error.message : 'Could not open this file. Try again.';
            notify(errorMessage(error, fallback), true);
          }
        }
        return (
          <li key={file.id} className="file-row">
            <div className="flex min-w-0 items-center gap-3">
              <span className="file-type" aria-hidden="true">{extension || 'FILE'}</span>
              <div className="min-w-0">
                <div className="file-title">{file.title}</div>
                <div className="muted text-sm">{sizeLabel(file.size)} · {dateLabel(file.created)}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {!onDelete && <button className="btn btn-secondary btn-small" onClick={() => void open(false)}>View</button>}
              <button className="btn btn-secondary btn-small" onClick={() => void open(true)}>Download</button>
              {onDelete && <button className="btn btn-danger btn-small" disabled={pending} onClick={() => onDelete(file)}>Delete</button>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? <p className="error-text" role="alert">{children}</p> : null;
}
