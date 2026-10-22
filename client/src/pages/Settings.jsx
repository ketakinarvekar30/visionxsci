import { useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { useSettings } from '../lib/settingsStore';
import { Avatar, AVATAR_NAMES, AVATAR_COLORS } from '../components/Avatar';
import { getProgress } from '../api/progressApi';
import './Settings.css';

const TABS = [
  ['profile', '👤', 'Profile'],
  ['appearance', '🎨', 'Appearance'],
  ['learning', '🎯', 'Learning'],
  ['voice', '🔊', 'Voice & AI'],
  ['quiz', '❓', 'Quiz'],
  ['remind', '🔔', 'Reminders'],
  ['about', 'ℹ️', 'About'],
];
const ACCENTS = ['#0f1c2e', '#2f6bff', '#00b894', '#ff4d5e', '#8b5cf6'];
// accepts "18:30" or the older "6:30 PM" and returns "18:30" for the time picker
const to24 = (t = '') => {
  const m = /(\d+):(\d+)\s*(AM|PM)?/i.exec(t);
  if (!m) return '18:00';
  let h = Number(m[1]);
  if (m[3]) h = (h % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0);
  return `${String(h).padStart(2, '0')}:${m[2]}`;
};
const GRADES = ['Std 6', 'Std 7', 'Std 8', 'Std 9', 'Std 10', 'Std 11', 'Std 12', 'College'];

function Switch({ on, onChange, label }) {
  return (
    <button type="button" className="st-sw" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />
  );
}

function Seg({ value, options, onChange }) {
  return (
    <div className="st-seg">
      {options.map(([v, text]) => (
        <button type="button" key={String(v)} className={String(v) === String(value) ? 'on' : ''} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

function Row({ title, hint, children, inline }) {
  return (
    <div className={inline ? 'st-row inline' : 'st-row'}>
      <div className="st-t">
        <b>{title}</b>
        {hint && <span>{hint}</span>}
      </div>
      <div className="st-ctl">{children}</div>
    </div>
  );
}

function Settings() {
  const { user } = useContext(AuthContext);
  const [s, update] = useSettings();
  const [tab, setTab] = useState('profile');
  const [stats, setStats] = useState(null);
  const [voices, setVoices] = useState([]);
  const [toast, setToast] = useState('');
  const timer = useRef(null);

  const set = (patch) => {
    update(patch);
    setToast('Saved');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 1400);
  };

  useEffect(() => {
    getProgress().then(setStats).catch(() => {});
  }, []);

  useEffect(() => {
    if (!('speechSynthesis' in window)) return undefined;
    const load = () => setVoices(window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en')));
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  const testVoice = () => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance("Hello! I'm Sci, your AI teacher. Let's explore science together.");
    const v = voices.find((x) => x.name === s.voiceName);
    if (v) u.voice = v;
    u.rate = s.voiceSpeed / 100;
    window.speechSynthesis.speak(u);
  };

  const letter = (user?.name || 'U').charAt(0).toUpperCase();

  return (
    <div className="st" style={{ '--st-accent': s.accent }}>
      <div className="top">
        <div>
          <h1>Settings</h1>
          <p>Make VisionXSci work the way you learn.</p>
        </div>
      </div>

      <div className="st-shell">
        <nav className="st-menu" aria-label="Settings sections">
          {TABS.map(([k, icon, text]) => (
            <button type="button" key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              <span className="st-ic">{icon}</span>
              {text}
            </button>
          ))}
        </nav>

        <div className="st-panel">
          {tab === 'profile' && (
            <div className="st-group">
              <div className="st-profile">
                <Avatar name={s.avatar} color={s.avatarColor} size={76} letter={letter} />
                <div>
                  <h3>{user?.name}</h3>
                  <p>{user?.email}</p>
                  <div className="st-chips">
                    <span>{s.grade}</span>
                  </div>
                </div>
              </div>

              <div className="st-stats">
                <div><b>{stats ? stats.lessonsStarted : '–'}</b><span>Lessons started</span></div>
                <div><b>{stats ? `${stats.bestStreak} days` : '–'}</b><span>Best streak</span></div>
                <div><b>{stats ? stats.xp : '–'}</b><span>Total XP</span></div>
              </div>

              <Row title="Class / Standard" hint="Used for the greeting and suggested lessons.">
                <select value={s.grade} onChange={(e) => set({ grade: e.target.value })} aria-label="Class">
                  {GRADES.map((g) => <option key={g}>{g}</option>)}
                </select>
              </Row>

              <div className="st-avpick">
                <b>Choose your avatar</b>
                <div className="st-avgrid">
                  {AVATAR_NAMES.map((n) => (
                    <button type="button" key={n} className={s.avatar === n ? 'on' : ''} aria-label={`${n} avatar`} style={{ background: s.avatarColor }} onClick={() => set({ avatar: n })}>
                      <Avatar name={n} color={s.avatarColor} size={64} />
                    </button>
                  ))}
                </div>
                <b>Background colour</b>
                <div className="st-swatches">
                  {AVATAR_COLORS.map((c) => (
                    <button type="button" key={c} className={s.avatarColor === c ? 'on' : ''} style={{ background: c }} aria-label={`Colour ${c}`} onClick={() => set({ avatarColor: c })} />
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'appearance' && (
            <>
              <div className="st-group">
                <h2>Theme</h2>
                <Row title="Colour mode" hint="Light, dark, or follow your device.">
                  <Seg value={s.theme} onChange={(v) => set({ theme: v })} options={[['light', 'Light'], ['dark', 'Dark'], ['system', 'System']]} />
                </Row>
                <Row title="Accent colour" hint="Used for buttons and highlights.">
                  <div className="st-swatches">
                    {ACCENTS.map((c) => (
                      <button type="button" key={c} className={s.accent === c ? 'on' : ''} style={{ background: c }} aria-label={`Accent ${c}`} onClick={() => set({ accent: c })} />
                    ))}
                  </div>
                </Row>
              </div>
              <div className="st-group">
                <h2>Reading</h2>
                <Row title="Text size" hint="Makes lesson text easier to read.">
                  <Seg value={s.textSize} onChange={(v) => set({ textSize: v })} options={[['14', 'Small'], ['16', 'Medium'], ['18', 'Large']]} />
                </Row>
                <div className="st-sample" style={{ fontSize: `${s.textSize}px` }}>
                  Sample: A carbon atom has 6 protons, 6 neutrons and 6 electrons.
                </div>
                <Row title="Reduce motion" hint="Fewer animations and transitions.">
                  <Switch on={s.reduceMotion} onChange={(v) => set({ reduceMotion: v })} label="Reduce motion" />
                </Row>
              </div>
              <div className="st-group">
                <h2>3D scenes</h2>
                <Row title="Auto-rotate scenes" hint="Scenes turn slowly until you touch them.">
                  <Switch on={s.autoRotate} onChange={(v) => set({ autoRotate: v })} label="Auto-rotate" />
                </Row>
              </div>
            </>
          )}

          {tab === 'learning' && (
            <>
              <div className="st-group">
                <h2>Daily goal</h2>
                <Row title="Lesson steps per day" hint="Counts toward the goal ring on your dashboard.">
                  <input type="range" min="1" max="10" value={s.goalSteps} onChange={(e) => set({ goalSteps: Number(e.target.value) })} aria-label="Steps per day" />
                  <b className="st-val">{s.goalSteps}</b>
                </Row>
                <Row title="Quizzes per day">
                  <Seg value={s.goalQuizzes} onChange={(v) => set({ goalQuizzes: v })} options={[[1, '1'], [2, '2'], [3, '3']]} />
                </Row>
                <Row title="XP target" hint="Earned from lessons and quizzes.">
                  <Seg value={s.goalXp} onChange={(v) => set({ goalXp: v })} options={[[25, '25'], [50, '50'], [100, '100']]} />
                </Row>
              </div>
              <div className="st-group">
                <h2>Lessons</h2>
                <Row title="Resume where I stopped" hint="Open a lesson at your last step.">
                  <Switch on={s.resume} onChange={(v) => set({ resume: v })} label="Resume" />
                </Row>
                <Row title="Highlight words as they are spoken">
                  <Switch on={s.highlight} onChange={(v) => set({ highlight: v })} label="Highlight words" />
                </Row>
                <Row title="Go to the next step automatically" hint="During a guided lesson.">
                  <Switch on={s.autoNext} onChange={(v) => set({ autoNext: v })} label="Auto next" />
                </Row>
              </div>
            </>
          )}

          {tab === 'voice' && (
            <>
              <div className="st-group">
                <h2>Teacher voice</h2>
                <Row title="Read lessons aloud" hint="Your AI teacher Sci speaks each step.">
                  <Switch on={s.voiceOn} onChange={(v) => set({ voiceOn: v })} label="Read aloud" />
                </Row>
                <Row title="Speaking speed" hint="Slower can help with new topics.">
                  <input type="range" min="70" max="130" value={s.voiceSpeed} onChange={(e) => set({ voiceSpeed: Number(e.target.value) })} aria-label="Speaking speed" />
                  <b className="st-val wide">{(s.voiceSpeed / 100).toFixed(2)}×</b>
                </Row>
                <Row title="Voice" hint="Uses the voices installed on your device.">
                  <select value={s.voiceName} onChange={(e) => set({ voiceName: e.target.value })} aria-label="Voice">
                    <option value="auto">Automatic (Indian English)</option>
                    {voices.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
                  </select>
                </Row>
                <Row title="Test the voice" inline>
                  <button type="button" className="st-btn ghost" onClick={testVoice}>▶ Play sample</button>
                </Row>
              </div>
              <div className="st-group">
                <h2>AI Tutor</h2>
                <Row title="Answer style" hint="How the tutor explains things.">
                  <Seg value={s.tutorStyle} onChange={(v) => set({ tutorStyle: v })} options={[['short', 'Short'], ['simple', 'Simple'], ['detailed', 'Detailed']]} />
                </Row>
                <Row title="Suggest YouTube videos" hint="Shows related videos under answers.">
                  <Switch on={s.videos} onChange={(v) => set({ videos: v })} label="Videos" />
                </Row>
              </div>
            </>
          )}

          {tab === 'quiz' && (
            <div className="st-group">
              <h2>Quiz defaults</h2>
              <Row title="Starting difficulty">
                <Seg value={s.quizDifficulty} onChange={(v) => set({ quizDifficulty: v })} options={[['Easy', 'Easy'], ['Medium', 'Medium'], ['Hard', 'Hard']]} />
              </Row>
              <Row title="Questions per quiz">
                <Seg value={s.quizCount} onChange={(v) => set({ quizCount: v })} options={[[5, '5'], [10, '10']]} />
              </Row>
              <Row title="Open quiz in full screen" hint="A distraction-free arena.">
                <Switch on={s.quizFullscreen} onChange={(v) => set({ quizFullscreen: v })} label="Quiz full screen" />
              </Row>
              <Row title="Sound effects" hint="Correct and wrong answer sounds.">
                <Switch on={s.quizSound} onChange={(v) => set({ quizSound: v })} label="Sound effects" />
              </Row>
            </div>
          )}

          {tab === 'remind' && (
            <div className="st-group">
              <h2>Reminders</h2>
              <p className="st-note">Reminders appear inside the app when you open it.</p>
              <Row title="Daily study reminder" hint="A gentle nudge to keep your streak.">
                <Switch on={s.remind} onChange={(v) => set({ remind: v })} label="Daily reminder" />
              </Row>
              <Row title="Reminder time">
                  <input type="time" value={to24(s.remindTime)} onChange={(e) => e.target.value && set({ remindTime: e.target.value })} aria-label="Reminder time" />
               
              </Row>
              <Row title="Streak in danger" hint="Warn me if I have not studied by evening.">
                <Switch on={s.streakWarn} onChange={(v) => set({ streakWarn: v })} label="Streak warning" />
              </Row>
              
            </div>
          )}

          {tab === 'about' && (
            <div className="st-group">
              <div className="st-profile">
                <span className="st-logo">V</span>
                <div>
                  <h3>VisionXSci</h3>
                  <p>AI-powered 3D interactive learning platform</p>
                  <div className="st-chips"><span>Version 1.0</span><span>Final-year diploma project</span></div>
                </div>
              </div>
              <Row title="Credits and licences" hint="3D models by their original creators." inline>
                <Link to="/credits" className="st-btn ghost">View credits</Link>
              </Row>
              <Row title="Built with">
                <span className="st-plain">React, Three.js, Node.js, MongoDB, Gemini</span>
              </Row>
            </div>
          )}
        </div>
      </div>

      <div className={toast ? 'st-toast on' : 'st-toast'} role="status">{toast}</div>
    </div>
  );
}

export default Settings;