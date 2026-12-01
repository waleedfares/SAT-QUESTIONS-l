import { useEffect, useRef, useState, type FormEvent } from 'react';
import { adminPB, errorMessage, type ActivationCode, type Buyer, type LibraryFile } from './pocketbase';
import { dateLabel, ErrorText, FileList, Header, Identity, Status, useSession, useToast } from './ui';

const codesCollection = adminPB.collection<ActivationCode>('activation_codes');
const usersCollection = adminPB.collection<Buyer>('users');
const filesCollection = adminPB.collection<LibraryFile>('library_files');
const tabs = ['Codes', 'Users', 'Files'] as const;
const metrics = [
  ['totalCodes', 'Total Codes'], ['unused', 'Unused'], ['used', 'Used'],
  ['totalUsers', 'Total Users'], ['activeUsers', 'Active Users'], ['totalFiles', 'Total Files'],
] as const;

type Stats = Record<(typeof metrics)[number][0], number>;
type Data = { stats: Stats; codes: ActivationCode[]; users: Buyer[]; files: LibraryFile[] };
type AdminAction = 'deactivate' | 'reactivate' | 'deactivate-by-code' | 'delete-user';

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
      <Header admin onLogout={record ? () => adminPB.authStore.clear() : undefined} />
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
  const [tab, setTab] = useState<(typeof tabs)[number]>('Codes');
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState('');
  const [pending, setPending] = useState(false);
  const [label, setLabel] = useState('');
  const [generated, setGenerated] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  async function load() {
    setLoadError('');
    try {
      const [stats, codes, users, files] = await Promise.all([
        adminPB.send<Stats>('/api/admin-stats', {}),
        codesCollection.getFullList({ sort: '-created', expand: 'used_by' }),
        usersCollection.getFullList({ sort: '-created' }),
        filesCollection.getFullList({ sort: '-created' }),
      ]);
      setData({ stats, codes, users, files });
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

  function generate(count: number) {
    void change(async () => {
      const result = await adminPB.send<{ codes: string[] }>('/api/generate-codes', {
        method: 'POST', body: { count, label },
      });
      setGenerated(result.codes);
      return count === 1 ? 'Code generated' : `${count} codes generated`;
    }, 'Could not generate codes.');
  }

  async function copyCodes() {
    try {
      await navigator.clipboard.writeText(generated.join('\n'));
      notify('Codes copied');
    } catch {
      notify('Could not copy. Select and copy the codes manually.', true);
    }
  }

  function userAction(action: AdminAction, id: string) {
    if (action === 'delete-user' && !window.confirm('Delete this buyer account?')) return;
    void change(async () => {
      await adminPB.send('/api/admin-action', { method: 'POST', body: { action, id } });
      if (action === 'delete-user') return 'Buyer deleted';
      return action === 'reactivate' ? 'Buyer reactivated' : 'Buyer deactivated';
    }, 'Could not update this buyer.');
  }

  function deleteCode(code: ActivationCode) {
    if (!window.confirm(`Delete unused code ${code.code_preview}?`)) return;
    void change(async () => {
      await codesCollection.delete(code.id);
      return 'Code deleted';
    }, 'Could not delete the code.');
  }

  function deleteFile(file: LibraryFile) {
    if (!window.confirm(`Delete “${file.title}” from the library?`)) return;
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
      <h1 className="page-title mb-6">Library admin</h1>
      <dl className="stat-grid">
        {metrics.map(([key, name]) => (
          <div className="panel stat" key={key}>
            <dt>{name}</dt>
            <dd>{data?.stats[key] ?? '–'}</dd>
          </div>
        ))}
      </dl>
      {loadError && <div className="my-4 flex flex-wrap items-center gap-3">
        <ErrorText>{loadError}</ErrorText>
        <button className="btn btn-secondary btn-small" disabled={pending} onClick={() => void load()}>Retry</button>
      </div>}

      <nav className="tabs" aria-label="Library admin sections">
        {tabs.map((item) => (
          <button key={item} className="tab" aria-current={tab === item ? 'page' : undefined} onClick={() => setTab(item)}>{item}</button>
        ))}
      </nav>

      {tab === 'Codes' && (
        <section className="panel section-panel">
          <h2>Activation codes</h2>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="field-label w-full sm:w-60">Label <span className="muted">(optional)</span>
              <input className="field" value={label} onChange={(event) => setLabel(event.target.value)} maxLength={200} />
            </label>
            <div className="flex flex-wrap gap-2">
              {[1, 10, 50].map((count) => (
                <button key={count} className={`btn ${count === 1 ? 'btn-primary' : 'btn-secondary'}`} disabled={pending} onClick={() => generate(count)}>
                  Generate {count}
                </button>
              ))}
            </div>
          </div>
          {!!generated.length && (
            <div className="generated">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3>New codes</h3>
                  <p className="muted text-sm">Copy them before leaving this page or generating another batch.</p>
                </div>
                <button className="btn btn-secondary btn-small" onClick={() => void copyCodes()}>Copy All</button>
              </div>
              <div className="generated-grid">
                {generated.map((code) => <code key={code}>{code}</code>)}
              </div>
            </div>
          )}
          {!data ? <p className="empty">{loadError ? 'Codes unavailable' : 'Loading codes…'}</p> : !data.codes.length ? (
            <p className="empty">No codes yet</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Code</th><th>Label</th><th>Status</th><th>Linked to</th><th>Actions</th></tr></thead>
                <tbody>
                  {data.codes.map((code) => {
                    const linked = code.expand?.used_by;
                    return (
                      <tr key={code.id}>
                        <td><code>{code.code_preview}</code></td>
                        <td>{code.label || '–'}</td>
                        <td><span className={`pill ${code.status === 'unused' ? 'pill-positive' : 'pill-neutral'}`}><i />
                          {code.status === 'unused' ? 'Unused' : 'Used'}
                        </span></td>
                        <td>{code.used_at ? (
                          <div>
                            <Identity name={linked?.name || code.used_by_name} email={linked?.email || code.used_by_email} avatar={linked?.avatar || code.used_by_avatar} />
                            <div className="muted mt-1 text-xs">{dateLabel(code.used_at)}{!code.used_by && ' · Account deleted'}</div>
                          </div>
                        ) : '–'}</td>
                        <td>{code.status === 'unused' ? (
                          <button className="btn btn-danger btn-small" disabled={pending} onClick={() => deleteCode(code)}>Delete</button>
                        ) : code.used_by ? (
                          <button className="btn btn-secondary btn-small" disabled={pending || linked?.is_active === false}
                            onClick={() => userAction('deactivate-by-code', code.id)}>Deactivate Linked User</button>
                        ) : '–'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'Users' && (
        <section className="panel section-panel">
          <h2>Users</h2>
          {!data ? <p className="empty">{loadError ? 'Users unavailable' : 'Loading users…'}</p> : !data.users.length ? (
            <p className="empty">No users yet</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>User</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>{data.users.map((user) => (
                  <tr key={user.id}>
                    <td><Identity name={user.name} email={user.email} avatar={user.avatar} /></td>
                    <td><Status active={user.is_active} /></td>
                    <td><div className="flex flex-wrap gap-2">
                      {user.is_active ? (
                        <button className="btn btn-secondary btn-small" disabled={pending} onClick={() => userAction('deactivate', user.id)}>Deactivate</button>
                      ) : user.activated_with_code && (
                        <button className="btn btn-secondary btn-small" disabled={pending} onClick={() => userAction('reactivate', user.id)}>Reactivate</button>
                      )}
                      <button className="btn btn-danger btn-small" disabled={pending} onClick={() => userAction('delete-user', user.id)}>Delete</button>
                    </div></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'Files' && (
        <section className="panel section-panel">
          <h2>Library files</h2>
          <div className={`dropzone ${dragging ? 'dropzone-active' : ''}`}
            onDragOver={(event) => { event.preventDefault(); if (!pending) setDragging(true); }}
            onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
            onDrop={(event) => { event.preventDefault(); setDragging(false); void upload(event.dataTransfer.files); }}>
            <p>{pending ? 'Working…' : 'Drag and drop files here'}</p>
            <p className="muted text-sm">PDF, JPG, PNG, DOCX or ZIP · Up to 200 MB per file</p>
            <button type="button" className="btn btn-primary btn-small" disabled={pending} onClick={() => fileInput.current?.click()}>
              Choose files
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
      )}
      {toast}
    </main>
  );
}
