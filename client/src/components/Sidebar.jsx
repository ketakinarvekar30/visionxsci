import { useContext, useState, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { tracks, gradesByTrack, getTopicsByGrade, dsTopicIds, algoTopicIds } from '../data/topics';
import { useSettings } from '../lib/settingsStore';
import { Avatar } from './Avatar';

const icons = {
  dash: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>,
  lab: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="2"/><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/></svg>,
  algo: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M5 20V12M12 20V5M19 20V9"/></svg>,
  ds: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M12 3l9 4.5-9 4.5-9-4.5L12 3z"/><path d="M3 12l9 4.5 9-4.5"/></svg>,
  ai: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>,
  settings: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>,
  chevron: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6"/></svg>,
  playzone: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M6 12h.01M9 9h.01M15 9a3 3 0 013 3 3 3 0 01-3 3M9 15a3 3 0 01-3-3 3 3 0 013-3"/><rect x="2" y="7" width="20" height="10" rx="5"/></svg>,
  quiz: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7"/><path d="M12 17h.01"/></svg>,
  credits: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s-7-4.4-9.5-9A5.5 5.5 0 0 1 12 6.5 5.5 5.5 0 0 1 21.5 12c-2.5 4.6-9.5 9-9.5 9z"/></svg>,
};

const links = [
  { to: '/dashboard', label: 'Dashboard', icon: icons.dash },
  { to: '/science-lab', label: 'Science Lab', icon: icons.lab },
  { to: '/algo-visualizer', label: 'Algorithms', icon: icons.algo },
  { to: '/ds-visualizer', label: 'Data Structures', icon: icons.ds },
  { to: '/play-zone', label: 'Play Zone', icon: icons.playzone, className: 'navplay' },
  { to: '/ai-tutor', label: 'AI Tutor', icon: icons.ai },
  { to: '/quiz', label: 'AI Quiz', icon: icons.quiz },
];

function Sidebar({ open = false }) {
  const { user, logoutUser } = useContext(AuthContext);
  const [cfg] = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [openTrack, setOpenTrack] = useState(null);
  const [openGrade, setOpenGrade] = useState(null);

  const activeTopicId = new URLSearchParams(location.search).get('topic');

  useEffect(() => {
    if (!confirmOpen) return;
    const onKey = (e) => e.key === 'Escape' && setConfirmOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmOpen]);

  const handleLogout = () => {
    logoutUser();
    navigate('/');
  };

  const toggleTrack = (name) => {
    setOpenTrack((cur) => (cur === name ? null : name));
    setOpenGrade(null);
  };

  const toggleGrade = (name) => {
    setOpenGrade((cur) => (cur === name ? null : name));
  };

  const goToTopic = (id) => {
  if (dsTopicIds.includes(id)) navigate(`/ds-visualizer?topic=${id}`);
  else if (algoTopicIds.includes(id)) navigate(`/algo-visualizer?topic=${id}`);
  else navigate(`/science-lab?topic=${id}`);
};
  return (
      <aside className={`side ${open ? 'open' : ''}`}>
      <div className="brand"><span className="dot"></span> VisionXSci</div>

      <div className="nav">
       {links.map((l) => (
  <NavLink
    key={l.to}
    to={l.to}
    className={({ isActive }) => `${l.className || ''} ${isActive ? 'on' : ''}`.trim()} >
    {l.icon}
    {l.label}
  </NavLink>
))}
      
      </div>

      <div className="lbl">TRACKS</div>
      <div className="track-list">
        {tracks.map((t) => {
          const grades = gradesByTrack[t.name] || [];
          const isOpen = openTrack === t.name;
          return (
            <div className="track-block" key={t.name}>
              <button type="button" className={`track-head ${isOpen ? 'open' : ''}`} onClick={() => toggleTrack(t.name)}>
                <i style={{ background: t.color }}></i>
                <span>{t.name}</span>
                <em className="chev">{icons.chevron}</em>
              </button>

              {isOpen && (
                <div className="track-body">
                  {grades.length === 0 && <div className="soon">Topics coming soon</div>}
                  {grades.map((g) => {
                    const gradeOpen = openGrade === g;
                    const gradeTopics = getTopicsByGrade(t.name, g);
                    return (
                      <div className="grade-block" key={g}>
                        <button type="button" className={`grade-head ${gradeOpen ? 'open' : ''}`} onClick={() => toggleGrade(g)}>
                          <span>{g}</span>
                          <em className="chev">{icons.chevron}</em>
                        </button>
                        {gradeOpen && (
                          <div className="grade-body">
                            {gradeTopics.map((topic) => (
                              <button
                                type="button"
                                key={topic.id}
                                className={`topic-item ${activeTopicId === topic.id ? 'active' : ''}`}
                                onClick={() => goToTopic(topic.id)}
                              >
                                {topic.flagship && <span className="star">★</span>}
                                {topic.title}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

            <div className="nav bottom-nav">
        <NavLink to="/credits" className={({ isActive }) => (isActive ? 'on' : '')}>
          {icons.credits}
          Credits
        </NavLink>
        <NavLink to="/settings" className={({ isActive }) => (isActive ? 'on' : '')}>
          {icons.settings}
          Settings
        </NavLink>
      </div>

      <button className="me" onClick={() => setConfirmOpen(true)}>
          <Avatar name={cfg.avatar} color={cfg.avatarColor} size={42} letter={user?.name?.[0]?.toUpperCase() || 'S'} />
        <div>
          <b>{user?.name || 'Student'}</b>
          <span>Log out</span>
        </div>
      </button>

      {confirmOpen && (
        <div className="modal-bg" onClick={() => setConfirmOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Log out of VisionXSci?</h3>
            <p>You'll need to log in again to continue learning.</p>
            <div className="modal-actions">
              <button className="btn-cancel" onClick={() => setConfirmOpen(false)}>Cancel</button>
              <button className="btn-danger" onClick={handleLogout}>Yes, log out</button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

export default Sidebar;