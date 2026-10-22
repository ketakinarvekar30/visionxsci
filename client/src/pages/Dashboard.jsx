import { useContext, useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { getProgress } from '../api/progressApi';
import { getTopic, dsTopicIds, algoTopicIds } from '../data/topics';
import { useSettings } from '../lib/settingsStore';

const topics = [
  { name: 'Structure of the Atom', to: '/science-lab?topic=atom' },
  { name: 'Bubble Sort', to: '/algo-visualizer?topic=dsa-sorting' },
  { name: 'Binary Search', to: '/algo-visualizer' },
  { name: 'Stack (Push / Pop)', to: '/ds-visualizer?topic=dsa-stack' },
  { name: 'Binary Trees', to: '/ds-visualizer?topic=dsa-binary-trees' },
  { name: 'Evolution of Mankind', to: '/science-lab?topic=evolution-of-mankind' },
  { name: 'AI Tutor', to: '/ai-tutor' },
  { name: 'AI Quiz', to: '/quiz' },
];

const RANKS = [
  { n: 'Rookie', e: '🐣', min: 0 },
  { n: 'Explorer', e: '🧭', min: 100 },
  { n: 'Scientist', e: '🔬', min: 300 },
  { n: 'Genius', e: '🧠', min: 700 },
  { n: 'Legend', e: '👑', min: 1500 },
];

// lessons that have a 3D scene, with an emoji for the "Up next" cards
const READY = [
  ['atom', '⚛️'], ['dsa-sorting', '⛏️'], ['natural-disasters', '🌋'], ['dsa-binary-trees', '🌳'],
  ['my-body', '🫀'], ['dsa-stack', '🥞'], ['rainbow-colors', '🌈'], ['dsa-arrays', '🚂'],
  ['magnet-magic', '🧲'], ['the-universe', '🌌'], ['evolution-of-mankind', '🦴'], ['laws-of-motion', '🚀'],
  ['plants-around-us', '🌱'], ['life-on-earth', '🦕'], ['simple-machines', '⚙️'], ['air', '💨'],
  ['plant-structure-function', '🌿'],
];
const NEXT_COLORS = ['#f97316', '#8b5cf6', '#16a34a'];

const FACTS = [
  ['An atom is ', '99.9999999%', ' empty space.'],
  ['Binary search finds one item in a million in just ', '20 steps', '.'],
  ['Light from the Sun takes about ', '8 minutes', ' to reach Earth.'],
  ['Your body has about ', '37 trillion', ' cells.'],
  ['A stack works like plates: the ', 'last one in', ' is the first one out.'],
  ['Plants make the ', 'oxygen', ' you breathe using sunlight.'],
  ['Merge sort splits a list in half again and again, then ', 'merges', ' it back sorted.'],
  ['Lightning is about ', '5 times hotter', ' than the surface of the Sun.'],
  ['A magnet always has ', 'two poles', ': cut it in half and each piece gets both again.'],
  ['The human heart beats about ', '100,000 times', ' every day.'],
];

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

const pageFor = (id) =>
  dsTopicIds.includes(id) ? '/ds-visualizer' : algoTopicIds.includes(id) ? '/algo-visualizer' : '/science-lab';
// "6:00 PM" -> 18
const toHour = (t = '') => {
  const m = /(\d+):(\d+)\s*(AM|PM)?/i.exec(t);
  if (!m) return 18;
  let h = Number(m[1]);
  if (m[3]) h = (h % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0);
  return h + Number(m[2]) / 60;
};
const dayOfYear = () => Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);

const ago = (date) => {
  const days = Math.floor((Date.now() - new Date(date).getTime()) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days} days ago`;
};
const cap = (s = '') => s.charAt(0).toUpperCase() + s.slice(1);

// number that counts up when it appears
function Count({ to }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf;
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / 900);
      setV(Math.round(to * p));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{v}</>;
}

function Dashboard() {
  const { user } = useContext(AuthContext);
  const [query, setQuery] = useState('');
  const [data, setData] = useState(null);
  const [ready, setReady] = useState(false);
  const [metric, setMetric] = useState('xp');
  const [factIdx, setFactIdx] = useState(dayOfYear());
  const searchRef = useRef(null);
  const [cfg] = useSettings();
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem('visionxsci_remind_dismissed') === new Date().toDateString(); } catch { return false; }
  });
  const dismissReminder = () => {
    setDismissed(true);
    try { localStorage.setItem('visionxsci_remind_dismissed', new Date().toDateString()); } catch { /* optional */ }
  };

  useEffect(() => {
    getProgress().then(setData).catch(() => setData(null));
    const t = setTimeout(() => setReady(true), 250);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const results = query.trim()
    ? topics.filter((t) => t.name.toLowerCase().includes(query.toLowerCase()))
    : [];
  const firstName = user?.name?.split(' ')[0] || 'Student';

  /* ---- numbers ---- */
  const xp = data?.xp || 0;
  const streak = data?.streak || 0;
  let ri = 0;
  RANKS.forEach((r, i) => { if (xp >= r.min) ri = i; });
  const rank = RANKS[ri];
  const nextRank = RANKS[ri + 1];
  const rankPct = nextRank ? Math.round(((xp - rank.min) / (nextRank.min - rank.min)) * 100) : 100;

  const last = data?.lastLesson;
  const lastTopic = last ? getTopic(last.topicId) : null;
  const lastSteps = lastTopic?.steps || [];
  const lastPct = last ? (last.done ? 100 : Math.round(((last.step + 1) / Math.max(1, last.totalSteps)) * 100)) : 0;

  const goal = data?.goal || [];
  const goalDone = goal.filter((g) => g.done).length;
  const goalLeft = goal.find((g) => !g.done);

  const week = data?.week || [];
  const vals = week.map((d) => d[metric] || 0);
  const maxVal = Math.max(1, ...vals);
  const todayIdx = week.findIndex((d) => d.today);
  const total = vals.reduce((a, b) => a + b, 0);
  const avg = todayIdx >= 0 ? Math.round(total / (todayIdx + 1)) : 0;
    // reminders from Settings
  const nowHour = new Date().getHours() + new Date().getMinutes() / 60;
  const studiedToday = todayIdx >= 0 && ((week[todayIdx].xp || 0) + (week[todayIdx].steps || 0)) > 0;
  let reminder = null;
  if (data && !dismissed) {
    if (cfg.streakWarn && streak > 0 && !studiedToday && nowHour >= 18) {
      reminder = { warn: true, icon: '🔥', title: `Your ${streak}-day streak is in danger`, text: 'Finish one lesson step or a quiz today to keep it going.' };
    } else if (cfg.remind && nowHour >= toHour(cfg.remindTime) && goal.length > 0 && goalDone < goal.length) {
      reminder = { warn: false, icon: '⏰', title: 'Time to study', text: `You have ${goal.length - goalDone} daily goal${goal.length - goalDone > 1 ? 's' : ''} left today.` };
    }
  }

  const quizzes = data?.recentQuizzes || [];
  const avgScore = quizzes.length
    ? Math.round((quizzes.reduce((s, q) => s + q.score / q.total, 0) / quizzes.length) * 100)
    : 0;

  const started = new Set(data?.startedIds || []);
  const upNext = READY.filter(([id]) => !started.has(id) && getTopic(id)).slice(0, 3);

  const badges = data?.badges || [];
  const earned = badges.filter((b) => b.on).length;
  const fact = FACTS[factIdx % FACTS.length];

  const R_HERO = 36;
  const C_HERO = 2 * Math.PI * R_HERO;
  const R_GOAL = 48;
  const C_GOAL = 2 * Math.PI * R_GOAL;
  const WEEKS = ['4 wks ago', '3 wks ago', '2 wks ago', 'Last week', 'This week'];

  return (
    <>
      <div className="top">
        <div>
          <h1>{getGreeting()}, {firstName}</h1>
          <p>{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} · Ready to see science move today?</p>
        </div>
        <div className="tools">
          <div className="search">
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search topics…"
            />
            <kbd>Ctrl K</kbd>
            {query.trim() && (
              <div className="results">
                {results.length === 0 && <a style={{ color: '#9aa9b6' }}>No topics found</a>}
                {results.map((t) => (
                  <Link key={t.name} to={t.to}>{t.name}</Link>
                ))}
              </div>
            )}
          </div>
          <div className="streak">{streak > 0 ? `🔥 ${streak}-day streak` : 'Start your streak today'}</div>
        </div>
      </div>
      {reminder && (
        <div className={reminder.warn ? 'db-remind warn' : 'db-remind'} role="status">
          <span aria-hidden="true">{reminder.icon}</span>
          <div><b>{reminder.title}</b><small>{reminder.text}</small></div>
          <Link to={last ? `${pageFor(last.topicId)}?topic=${last.topicId}&step=${last.done ? 0 : last.step}` : '/science-lab'}>Study now</Link>
          <button type="button" onClick={dismissReminder} aria-label="Dismiss reminder">✕</button>
        </div>
      )}
      {/* level strip */}
      <section className="db-level">
        <div className="db-rank" aria-hidden="true">{rank.e}</div>
        <div className="db-who"><b>{rank.n}</b><span>Level {ri + 1} · keep climbing</span></div>
        <div className="db-xpbar">
          <div className="db-row"><span>{xp} XP</span><span>{nextRank ? `${nextRank.min - xp} XP to ${nextRank.n}` : 'Top rank reached!'}</span></div>
          <div className="db-track"><i style={{ width: ready ? `${rankPct}%` : 0 }}></i></div>
        </div>
        <div className="db-mini">
          <div><b><Count to={data?.quizzesTaken || 0} /></b><span>quizzes</span></div>
          <div><b><Count to={data?.lessonsDone || 0} /></b><span>lessons done</span></div>
          <div><b><Count to={data?.bestStreak || 0} /></b><span>best streak</span></div>
        </div>
      </section>

      <div className="db-bento">
        {/* continue learning */}
        {last ? (
          <Link to={`${pageFor(last.topicId)}?topic=${last.topicId}&step=${last.done ? 0 : last.step}`} className="db-card db-hero">
            <div className="db-ringwrap">
              <svg viewBox="0 0 84 84" aria-hidden="true">
                <circle cx="42" cy="42" r={R_HERO} fill="none" stroke="rgba(255,255,255,.4)" strokeWidth="9" />
                <circle cx="42" cy="42" r={R_HERO} fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeDasharray={C_HERO} strokeDashoffset={ready ? C_HERO * (1 - lastPct / 100) : C_HERO} style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(.2,.8,.2,1)' }} />
              </svg>
              <b>{lastPct}%</b>
            </div>
            <span className="db-tag">{last.done ? 'COMPLETED · REVISE?' : 'CONTINUE LEARNING'}</span>
            <h2>{last.title}</h2>
            <p>
              {last.track} ·{' '}
              {last.done
                ? 'you finished this one. Watch it again!'
                : `you stopped at step ${last.step + 1} of ${last.totalSteps}${lastSteps[last.step] ? `: ${lastSteps[last.step].title}` : ''}.`}
            </p>
            <div className="db-steps" aria-label="Lesson steps">
              {Array.from({ length: last.totalSteps }).map((_, i) => (
                <i key={i} className={last.done || i < last.step ? 'done' : i === last.step ? 'now' : ''} data-t={`${i + 1}. ${lastSteps[i]?.title || ''}`}></i>
              ))}
            </div>
            <span className="db-cta">{last.done ? 'Revise lesson' : 'Resume lesson'} →</span>
            <div className="atom" aria-hidden="true">
              <div className="orbit o1"><div className="el" style={{ background: '#2f6ff0' }}></div></div>
              <div className="orbit o2"><div className="el" style={{ background: '#fff' }}></div></div>
              <div className="orbit o3"><div className="el" style={{ background: '#ffc93c' }}></div></div>
              <div className="nuc"></div>
            </div>
          </Link>
        ) : (
          <Link to="/science-lab" className="db-card db-hero">
            <span className="db-tag">START LEARNING</span>
            <h2>Begin your first lesson</h2>
            <p>Pick any topic in the Science Lab. Your progress will appear here.</p>
            <span className="db-cta">Open Science Lab →</span>
            <div className="atom" aria-hidden="true">
              <div className="orbit o1"><div className="el" style={{ background: '#2f6ff0' }}></div></div>
              <div className="orbit o2"><div className="el" style={{ background: '#fff' }}></div></div>
              <div className="orbit o3"><div className="el" style={{ background: '#ffc93c' }}></div></div>
              <div className="nuc"></div>
            </div>
          </Link>
        )}

        {/* today's goal */}
        <section className="db-card db-goal">
          <div className="db-head"><h3>Today's goal</h3><small>Resets at midnight</small></div>
          <div className="db-goalbody">
            <div className="db-goalring">
              <svg viewBox="0 0 112 112" aria-hidden="true">
                <circle cx="56" cy="56" r={R_GOAL} fill="none" stroke="#f1f6f7" strokeWidth="12" />
                <circle cx="56" cy="56" r={R_GOAL} fill="none" stroke="#ff5d5d" strokeWidth="12" strokeLinecap="round" strokeDasharray={C_GOAL} strokeDashoffset={ready && goal.length ? C_GOAL * (1 - goalDone / goal.length) : C_GOAL} style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(.2,.8,.2,1)' }} />
              </svg>
              <b>{goalDone}/{goal.length || 3}<small>done</small></b>
            </div>
            <ul className="db-todo">
              {goal.map((g) => (
                <li key={g.label} className={g.done ? 'done' : ''}>
                  <span className="db-box">{g.done ? '✓' : ''}</span>
                  <span>{g.label}</span>
                  <em>{g.have}/{g.need}</em>
                </li>
              ))}
            </ul>
          </div>
          <p className="db-note">
            {goal.length && goalDone === goal.length
              ? "All goals done today. Great job! 🎉"
              : goalLeft
              ? `Keep going: ${goalLeft.need - goalLeft.have} to go on "${goalLeft.label.toLowerCase()}". This keeps your streak alive.`
              : 'Finish a lesson step or a quiz to start today\'s goal.'}
          </p>
        </section>

        {/* streak heatmap */}
        <section className="db-card db-streakcard">
          <div className="db-head"><h3>Streak</h3><small>Best quiz streak: {data?.bestStreak || 0}</small></div>
          <div className="db-flame"><b><Count to={streak} /></b><span>{streak === 1 ? 'day' : 'days'} in a row</span></div>
          <div className="db-heat" role="img" aria-label="Activity over the last five weeks">
            <span></span>
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => <span key={i} className="db-wl">{l}</span>)}
            {(data?.heat || []).map((row, r) => (
              <HeatRow key={r} label={WEEKS[r]} row={row} />
            ))}
          </div>
          <div className="db-legend">Less <i></i><i className="l1"></i><i className="l2"></i><i className="l3"></i> More</div>
        </section>

        {/* weekly chart */}
        <section className="db-card db-chart">
          <div className="db-head">
            <h3>This week</h3>
            <div className="db-seg" role="tablist" aria-label="Chart metric">
              <button className={metric === 'xp' ? 'on' : ''} onClick={() => setMetric('xp')} role="tab">XP</button>
              <button className={metric === 'steps' ? 'on' : ''} onClick={() => setMetric('steps')} role="tab">Lesson steps</button>
            </div>
          </div>
          <div className="db-bars">
            {week.map((d, i) => (
              <div key={i} className={`db-bar ${d.today ? 'today' : ''} ${d.future ? 'none' : ''}`}>
                <div className="db-v">{d.future ? '' : d[metric]}</div>
                <div className="db-col" style={{ height: ready ? (d.future ? 6 : Math.max(6, Math.round((d[metric] / maxVal) * 140))) : 0 }}></div>
              </div>
            ))}
          </div>
          <div className="db-days">
            {week.map((d, i) => <div key={i} className={d.today ? 't' : ''}>{d.letter}</div>)}
          </div>
          <div className="db-foot">
            <span>Total <b>{total}</b></span>
            <span>Best day <b>{maxVal === 1 && total === 0 ? 0 : maxVal}</b></span>
            <span>Daily average <b>{avg}</b></span>
          </div>
        </section>

        {/* recent quizzes */}
        <section className="db-card db-quizzes">
          <div className="db-head"><h3>Recent quizzes</h3><small>{quizzes.length ? `Average ${avgScore}%` : ''}</small></div>
          {quizzes.length === 0 && <p className="db-empty">No quizzes yet. Take your first one and it will show up here.</p>}
          {quizzes.map((q, i) => {
            const p = Math.round((q.score / q.total) * 100);
            return (
              <div className="db-qrow" key={i}>
                <div><b>{q.topic}</b><small>{cap(q.difficulty)} · {ago(q.date)}</small></div>
                <div className="db-t"><i style={{ width: `${p}%`, background: p >= 80 ? '#00c2a8' : p >= 50 ? '#ffc93c' : '#ff5d5d' }}></i></div>
                <div className="db-s">{q.score}/{q.total}</div>
              </div>
            );
          })}
          <Link className="db-link" to="/quiz">Take a new quiz →</Link>
        </section>

        {/* up next */}
        <section className="db-card db-next">
          <div className="db-head"><h3>Up next for you</h3><small>Lessons you haven't started</small></div>
          {upNext.length === 0 ? (
            <p className="db-empty">You have opened every lesson. Amazing! 🎉</p>
          ) : (
            <div className="db-nextgrid">
              {upNext.map(([id, emoji], i) => {
                const t = getTopic(id);
                return (
                  <Link key={id} className="db-lesson" style={{ '--c': NEXT_COLORS[i % 3] }} to={`${pageFor(id)}?topic=${id}`}>
                    <div className="db-ico">{emoji}</div>
                    <b>{t.title}</b>
                    <span>{dsTopicIds.includes(id) ? 'Data Structures' : algoTopicIds.includes(id) ? 'Algorithms' : t.grade} · {t.steps?.length || 0} steps</span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* shortcuts */}
        <div className="db-quick">
          <Link className="db-qk q5" to="/science-lab"><b>Science Lab</b><small>Std 1–12 in 3D</small><span aria-hidden="true">🔭</span></Link>
          <Link className="db-qk q6" to="/ai-tutor"><b>AI Tutor</b><small>Ask anything, get videos</small><span aria-hidden="true">💬</span></Link>
          <Link className="db-qk q1" to="/algo-visualizer"><b>Algorithm Visualizer</b><small>Watch sorting run</small><span aria-hidden="true">📊</span></Link>
          <Link className="db-qk q2" to="/ds-visualizer"><b>Data Structures</b><small>Stacks, trees, arrays</small><span aria-hidden="true">🥞</span></Link>
          <Link className="db-qk q3" to="/quiz"><b>AI Quiz</b><small>Earn XP on any topic</small><span aria-hidden="true">🧠</span></Link>
          <Link className="db-qk q4" to="/play-zone"><b>Play Zone</b><small>Learn through games</small><span aria-hidden="true">🎮</span></Link>
        </div>

        {/* badges */}
        <section className="db-card db-badges">
          <div className="db-head"><h3>Badges</h3><small>{earned} of {badges.length || 8} earned</small></div>
          <div className="db-bgrid">
            {badges.map((b) => (
              <div key={b.n} className={`db-badge ${b.on ? 'on' : ''}`} title={b.d}>
                <span>{b.e}</span><b>{b.n}</b><small>{b.d}</small>
              </div>
            ))}
          </div>
        </section>

        {/* fact */}
        <section className="db-card db-fact">
          <span className="db-tag">DID YOU KNOW?</span>
          <div className="db-txt">{fact[0]}<em>{fact[1]}</em>{fact[2]}</div>
          <button type="button" onClick={() => setFactIdx((n) => n + 1)}>Another fact</button>
        </section>
      </div>
    </>
  );
}

function HeatRow({ label, row }) {
  return (
    <>
      <span className="db-wk">{label}</span>
      {row.map((c, i) => (
        <i
          key={i}
          className={c.level < 0 ? 'future' : `${c.level ? `l${c.level}` : ''} ${c.today ? 'today' : ''}`}
          title={c.level < 0 ? '' : ['No activity', 'A little learning', 'Good day', 'Big day'][c.level]}
        ></i>
      ))}
    </>
  );
}

export default Dashboard;