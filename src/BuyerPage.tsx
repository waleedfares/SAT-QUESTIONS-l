import { useEffect, useState } from 'react';
import { buyerPB, errorMessage, type Buyer, type LibraryFile } from './pocketbase';
import { ErrorText, FileList, Identity, useSession, useToast } from './ui';

const users = buyerPB.collection<Buyer>('users');
const library = buyerPB.collection<LibraryFile>('library_files');

export default function BuyerPage() {
  const { record, checking } = useSession<Buyer>(buyerPB, 'users');
  const { notify, toast } = useToast();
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

  function logout() {
    buyerPB.authStore.clear();
    setError('');
    setFiles(null);
  }

  return (
    <>
      {checking ? (
        <main className="buyer-entry">
          <p className="muted" role="status">Checking session…</p>
        </main>
      ) : !record ? (
        <main className="buyer-entry">
          <section className="buyer-card login-card" aria-labelledby="login-title">
            <h1 id="login-title">Questions <span>Library</span></h1>
            <button className="btn btn-secondary google-button" disabled={pending} onClick={() => void login()}>
              <span className="google-mark" aria-hidden="true">G</span>
              {pending ? 'Connecting…' : 'Login with Google'}
            </button>
            <ErrorText>{error}</ErrorText>
          </section>
        </main>
      ) : !record.is_active ? (
        <main className="buyer-entry activation-layout">
          <section className="buyer-card activation-card" aria-labelledby="activation-title">
            <h1 id="activation-title">Waiting for access</h1>
            <p>Your library will open here once an admin activates your account.</p>
          </section>
          <aside className="activation-account" aria-label="Signed-in account">
            <p className="account-label">Signed in as</p>
            <Identity name={record.name} email={record.email} avatar={record.avatar} />
            <button className="btn btn-secondary btn-small" onClick={logout}>Log out</button>
          </aside>
        </main>
      ) : (
        <main className="buyer-library">
          <section aria-labelledby="library-title" className="library-content">
            <div className="library-heading">
              <h1 id="library-title" className="page-title">Your library</h1>
              <div className="buyer-account library-account">
                <Identity name={record.name} email={record.email} avatar={record.avatar} />
                <button className="btn btn-secondary btn-small" onClick={logout}>Log out</button>
              </div>
            </div>
            <div className="library-index">
              <h2>Files</h2>
              {!!files?.length && <span className="library-count">{files.length} {files.length === 1 ? 'file' : 'files'}</span>}
            </div>
            <div className="buyer-files" aria-busy={!files && !fileError}>
              <ErrorText>{fileError}</ErrorText>
              {files ? <FileList rows={files} pb={buyerPB} notify={notify} /> : !fileError && <p className="empty" role="status">Loading files…</p>}
            </div>
          </section>
        </main>
      )}
      {toast}
    </>
  );
}
