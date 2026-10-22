import { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';

function Settings() {
  const { user } = useContext(AuthContext);

  return (
    <>
      <div className="top">
        <div>
          <h1>Settings</h1>
          <p>Manage your account.</p>
        </div>
      </div>

      <div className="set-card">
        <h3>Profile</h3>
        <div className="set-row"><span>Name</span><b>{user?.name}</b></div>
        <div className="set-row"><span>Email</span><b>{user?.email}</b></div>
      </div>
    </>
  );
}

export default Settings;