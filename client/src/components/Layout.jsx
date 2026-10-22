import { useContext, useState, useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import Sidebar from './Sidebar';
import '../pages/Dashboard.css';

function Layout() {
  const { user } = useContext(AuthContext);
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  // close the menu whenever the page changes
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  // Esc closes the menu
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  if (!user) return <Navigate to="/" replace />;

  return (
    <div className="dash">
      <div className="mobilebar">
        <button type="button" className="menu-btn" onClick={() => setMenuOpen(true)} aria-label="Open menu">☰</button>
        <div className="mb-brand"><span className="dot"></span> VisionXSci</div>
      </div>

      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)}></div>}

      <div className="app">
        <Sidebar open={menuOpen} />
        <main className="main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default Layout;