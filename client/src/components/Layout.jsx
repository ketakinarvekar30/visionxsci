import { useContext } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import Sidebar from './Sidebar';
import '../pages/Dashboard.css';

function Layout() {
  const { user } = useContext(AuthContext);

  if (!user) return <Navigate to="/" replace />;

  return (
    <div className="dash">
      <div className="app">
        <Sidebar />
        <main className="main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default Layout;