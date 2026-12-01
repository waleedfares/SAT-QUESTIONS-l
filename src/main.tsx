import { createRoot } from 'react-dom/client';
import BuyerPage from './BuyerPage';
import AdminPage from './AdminPage';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  window.location.pathname.replace(/\/$/, '') === '/admin' ? <AdminPage /> : <BuyerPage />,
);
