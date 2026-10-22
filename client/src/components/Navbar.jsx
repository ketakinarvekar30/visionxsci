import { Link, useNavigate } from 'react-router-dom';
import { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';

function Navbar() {
  const { user, logoutUser } = useContext(AuthContext);
  const navigate = useNavigate();

  const handleLogout = () => {
    logoutUser();
    navigate('/');
  };

  if (!user) return null; // hide navbar on login/signup pages

  return (
    <nav style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '15px 30px',
      backgroundColor: '#2c3e50',
      color: 'white',
      fontFamily: 'sans-serif',
    }}>
      <div style={{ fontWeight: 'bold', fontSize: '18px' }}>VisionXSci</div>
      <div style={{ display: 'flex', gap: '20px' }}>
        <Link to="/dashboard" style={{ color: 'white', textDecoration: 'none' }}>Dashboard</Link>
        <Link to="/algo-visualizer" style={{ color: 'white', textDecoration: 'none' }}>Algorithm Visualizer</Link>
        <Link to="/ds-visualizer" style={{ color: 'white', textDecoration: 'none' }}>Data Structures</Link>
      </div>
      <button onClick={handleLogout} style={{ padding: '6px 14px' }}>Logout</button>
    </nav>
  );
}

export default Navbar;