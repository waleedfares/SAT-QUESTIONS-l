import { useEffect, useRef, useState, type FormEvent } from 'react';
import { adminPB, errorMessage, type Buyer, type LibraryFile } from './pocketbase';
import { ErrorText, FileList, Identity, Status, useSession, useToast } from './ui';

const usersCollection = adminPB.collection<Buyer>('users');
const filesCollection = adminPB.collection<LibraryFile>('library_files');

type Data = { users: Buyer[]; files: LibraryFile[] };

export default function AdminPage() {
  const { record, checking } = useSession(adminPB, '_superusers');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError('');
    try {
      await adminPB.collection('_superusers').authWithPassword(String(form.get('email')), String(form.get('password')));
    } catch (error) {
      setError(errorMessage(error, 'Could not sign in. Try again.'));
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {checking ? <main className="shell main-space muted">Checking session…</main> : record ? (
        <AdminDashboard key={record.id} email={String(record.email)} />
      ) : (
        <main className="shell sign-in">
          <section className="panel admin-login">
            <h1 className="page-title">Admin sign in</h1>
            <form className="mt-6 grid gap-4" onSubmit={(event) => void login(event)}>
              <label className="field-label">Email
                <input className="field" name="email" type="email" autoComplete="username" required />
              </label>
              <label className="field-label">Password
                <input className="field" name="password" type="password" autoComplete="current-password" required />
              </label>
              <button className="btn btn-primary mt-1" type="submit" disabled={pending}>
                {pending ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
            <ErrorText>{error}</ErrorText>
          </section>
        </main>
      )}
    </>
  );
}

function AdminDashboard({ email }: { email: string }) {
  const { notify, toast } = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState('');
  const [pending, setPending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  async function load() {
    setLoadError('');
    try {
      const [users, files] = await Promise.all([
        usersCollection.getFullList({ sort: '-created' }),
        filesCollection.getFullList({ sort: '-created' }),
      ]);
      setData({ users, files });
    } catch (error) {
      setLoadError(errorMessage(error, 'Could not load the dashboard.'));
    }
  }

  useEffect(() => { void load(); }, []);

  async function change(action: () => Promise<string>, fallback: string) {
    setPending(true);
    try {
      notify(await action());
      await load();
    } catch (error) {
      notify(errorMessage(error, fallback), true);
    } finally {
      setPending(false);
    }
  }

  function toggleAccess(user: Buyer) {
    const action = user.is_active ? 'deactivate' : 'activate';
    void change(async () => {
      await adminPB.send('/api/admin-action', { method: 'POST', body: { action, id: user.id } });
      return action === 'activate' ? 'Library access granted' : 'Library access revoked';
    }, 'Could not change library access.');
  }

  function deleteFile(file: LibraryFile) {
    void change(async () => {
      await filesCollection.delete(file.id);
      return 'File deleted';
    }, 'Could not delete the file.');
  }

  async function upload(selected: globalThis.FileList) {
    if (!selected.length || pending) return;
    const dropped = Array.from(selected);
    setPending(true);
    const failures: string[] = [];
    let uploaded = 0;
    try {
      for (const file of dropped) {
        try {
          if (file.size > 200 * 1024 * 1024) {
            failures.push(`${file.name} exceeds 200 MB`);
            continue;
          }
          await filesCollection.create({
            file, title: (file.name.replace(/\.[^.]+$/, '') || file.name).slice(0, 255),
            size: file.size, uploaded_by: email,
          });
          uploaded++;
        } catch (error) {
          failures.push(`${file.name} · ${errorMessage(error, 'Upload failed')}`);
        }
      }
      const success = uploaded ? `${uploaded} ${uploaded === 1 ? 'file' : 'files'} uploaded` : '';
      notify([success, ...failures].filter(Boolean).join(' · '), failures.length > 0);
      if (uploaded) await load();
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="shell main-space">
      <div className="dashboard-heading">
        <h1 className="page-title">Library admin</h1>
        <button className="btn btn-secondary btn-small" onClick={() => adminPB.authStore.clear()}>Log out</button>
      </div>
      {loadError && <div className="my-4 flex flex-wrap items-center gap-3">
        <ErrorText>{loadError}</ErrorText>
        <button className="btn btn-secondary btn-small" disabled={pending} onClick={() => void load()}>Retry</button>
      </div>}

      <section className="panel section-panel upload-panel">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>Library files</h2>
          {data && <span className="muted text-sm">{data.files.length} {data.files.length === 1 ? 'file' : 'files'}</span>}
        </div>
        <div className={`dropzone ${dragging ? 'dropzone-active' : ''}`}
          onDragOver={(event) => { event.preventDefault(); if (!pending) setDragging(true); }}
          onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
          onDrop={(event) => { event.preventDefault(); setDragging(false); void upload(event.dataTransfer.files); }}>
          <div>
            <p className="font-semibold">{pending ? 'Working…' : 'Drag and drop files here'}</p>
            <p className="muted mt-1 text-sm">PDF, JPG, PNG, DOCX or ZIP · Up to 200 MB per file</p>
          </div>
          <button type="button" className="btn btn-primary" disabled={pending} onClick={() => fileInput.current?.click()}>
            Upload files
          </button>
          <input ref={fileInput} type="file" accept=".pdf,.jpg,.jpeg,.png,.docx,.zip" hidden multiple
            onChange={(event) => {
              if (event.currentTarget.files) void upload(event.currentTarget.files);
              event.currentTarget.value = '';
            }}
          />
        </div>
        {data ? <FileList rows={data.files} pb={adminPB} notify={notify} onDelete={deleteFile} pending={pending} /> :
          <p className="empty">{loadError ? 'Files unavailable' : 'Loading files…'}</p>}
      </section>

      <section className="panel section-panel admin-section">
        <h2>Users</h2>
        {!data ? <p className="empty">{loadError ? 'Users unavailable' : 'Loading users…'}</p> : !data.users.length ? (
          <p className="empty">No users yet</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table user-table">
              <thead><tr><th>User</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>{data.users.map((user) => (
                <tr key={user.id}>
                  <td className="user-cell"><Identity name={user.name} email={user.email} avatar={user.avatar} /></td>
                  <td className="row-status"><Status active={user.is_active} /></td>
                  <td className="row-actions">
                    <button className={`btn ${user.is_active ? 'btn-secondary' : 'btn-primary'} btn-small`}
                      disabled={pending} onClick={() => toggleAccess(user)}>
                      {user.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
      {toast}
    </main>
  );
}
