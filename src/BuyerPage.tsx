import { useEffect, useState, type FormEvent } from 'react';
import { buyerPB, errorMessage, type Buyer, type LibraryFile } from './pocketbase';
import { ErrorText, FileList, Identity, Status, useSession, useToast } from './ui';

const users = buyerPB.collection<Buyer>('users');
const library = buyerPB.collection<LibraryFile>('library_files');

export default function BuyerPage() {
  const { record, checking } = useSession<Buyer>(buyerPB, 'users');
  const { notify, toast } = useToast();
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [files, setFiles] = useState<LibraryFile[] | null>(null);
  const [fileError, setFileError] = useState('');
  const userId = record?.id;
  const active = record?.is_active;

  useEffect(() => {
    if (!userId) return;
    const subscription = users.subscribe(userId, ({ action, record: updated }) => {
      if (buyerPB.authStore.record?.id !== userId) return;
      if (action === 'delete') buyerPB.authStore.clear();
      else buyerPB.authStore.save(buyerPB.authStore.token, updated);
    });
    void subscription.catch(() => {});
    return () => { void subscription.then((unsubscribe) => unsubscribe()).catch(() => {}); };
  }, [userId]);

  useEffect(() => {
    setFiles(null);
    setFileError('');
    if (!active) return;
    let mounted = true;
    let request = 0;
    async function load() {
      const index = ++request;
      try {
        const rows = await library.getFullList({ sort: '-created' });
        if (mounted && index === request) {
          setFiles(rows);
          setFileError('');
        }
      } catch (error) {
        if (mounted && index === request) setFileError(errorMessage(error, 'Could not load files. Refresh to try again.'));
      }
    }
    void load();
    const subscription = library.subscribe('*', () => void load());
    void subscription.then(load).catch(() => {});
    window.addEventListener('focus', load);
    return () => {
      mounted = false;
      window.removeEventListener('focus', load);
      void subscription.then((unsubscribe) => unsubscribe()).catch(() => {});
    };
  }, [userId, active]);

  async function login() {
    setPending(true);
    setError('');
    try {
      await users.authWithOAuth2({ provider: 'google' });
    } catch (error) {
      setError(errorMessage(error, 'Could not sign in with Google. Try again.'));
    } finally {
      setPending(false);
    }
  }

  async function activate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record) return;
    setPending(true);
    setError('');
    try {
      await buyerPB.send('/api/activate', { method: 'POST', body: { code } });
      const updated = await users.getOne(record.id);
      if (buyerPB.authStore.record?.id !== updated.id) return;
      buyerPB.authStore.save(buyerPB.authStore.token, updated);
      setCode('');
      notify('Library activated');
    } catch (error) {
      if (buyerPB.authStore.record?.id === record.id) {
        setError(errorMessage(error, 'Could not activate. Try again.'));
      }
    } finally {
      setPending(false);
    }
  }

  function logout() {
    buyerPB.authStore.clear();
    setError('');
    setCode('');
    setFiles(null);
  }

  return (
    <>
      {checking ? <main className="shell main-space muted">Checking session…</main> : !record ? (
        <main className="shell sign-in">
          <div className="sign-in-card">
            <section className="sign-in-content">
              <h1>Questions<br className="hidden sm:block" /> Library</h1>
              <p className="muted">Sign in with Google to activate your code and access the shared library.</p>
              <button className="btn btn-primary google-button" disabled={pending} onClick={() => void login()}>
                <span className="google-mark" aria-hidden="true">G</span>
                {pending ? 'Connecting…' : 'Login with Google'}
              </button>
              <ErrorText>{error}</ErrorText>
            </section>
            <div className="library-art" aria-hidden="true">
              <div className="art-grid" />
              <div className="art-paper art-paper-back" />
              <div className="art-paper art-paper-middle" />
              <div className="art-paper art-paper-front">
                <i /><i /><i /><i /><i />
              </div>
            </div>
          </div>
        </main>
      ) : (
        <main className="shell main-space">
          <div className="dashboard-heading">
            <h1 className="page-title">Your library</h1>
            <button className="btn btn-secondary btn-small" onClick={logout}>Log out</button>
          </div>
          <div className="panel account-panel">
            <Identity name={record.name} email={record.email} avatar={record.avatar} />
            <Status active={record.is_active} />
          </div>
          {!record.is_active ? (
            <section className="panel section-panel mt-5">
              <h2>Activate access</h2>
              <form className="mt-4 flex flex-col items-start gap-3 sm:flex-row sm:items-end" onSubmit={(event) => void activate(event)}>
                <label className="field-label w-full sm:w-64">
                  Enter code
                  <input
                    className="field code-input" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())}
                    placeholder="8-character code" autoCapitalize="characters" spellCheck={false}
                    autoComplete="off" maxLength={8} required
                  />
                </label>
                <button className="btn btn-primary" type="submit" disabled={pending || code.length !== 8}>
                  {pending ? 'Activating…' : 'Activate'}
                </button>
              </form>
              <ErrorText>{error}</ErrorText>
            </section>
          ) : (
            <section className="panel section-panel mt-5">
              <h2>Library files</h2>
              <ErrorText>{fileError}</ErrorText>
              {files ? <FileList rows={files} pb={buyerPB} notify={notify} /> : !fileError && <p className="empty">Loading files…</p>}
            </section>
          )}
        </main>
      )}
      {toast}
    </>
  );
}
