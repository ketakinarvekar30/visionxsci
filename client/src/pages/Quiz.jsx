import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { saveQuiz } from '../api/progressApi';
import './Quiz.css';
import { getSettings } from '../lib/settingsStore';

const API_URL = `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/quiz`;
const HISTORY_KEY = 'visionxsci_quiz_history';

const TOPIC_GROUPS = [
  {
    id: 'science',
    label: 'Science',
    topics: [
      { t: 'Atom and atomic structure', n: 'Atom', e: '⚛️', c: '#3b82f6' },
      { t: 'Plants and photosynthesis', n: 'Plants', e: '🌱', c: '#22c55e' },
      { t: 'Human body systems', n: 'My Body', e: '🫀', c: '#ff6b6b' },
      { t: 'Magnetism', n: 'Magnets', e: '🧲', c: '#ef4444' },
      { t: 'Light, prism and rainbow colours', n: 'Light & Colours', e: '🌈', c: '#a855f7' },
      { t: "Newton's laws of motion", n: 'Laws of Motion', e: '🚀', c: '#0ea5e9' },
      { t: 'The Universe, planets and stars', n: 'The Universe', e: '🌌', c: '#6366f1' },
      { t: 'Evolution of mankind', n: 'Evolution', e: '🦴', c: '#d97706' },
      { t: 'Natural disasters', n: 'Natural Disasters', e: '🌋', c: '#f97316' },
    ],
  },
  {
    id: 'dsa',
    label: 'Data Structures & Algorithms',
    topics: [
      { t: 'Arrays in data structures', n: 'Arrays', e: '🚂', c: '#06b6d4' },
      { t: 'Stack in data structures', n: 'Stack', e: '🥞', c: '#f59e0b' },
      { t: 'Binary trees and binary search trees', n: 'Binary Trees', e: '🌳', c: '#16a34a' },
      { t: 'Sorting algorithms (bubble, selection, insertion, merge)', n: 'Sorting', e: '⛏️', c: '#8b5cf6' },
      { t: 'Linked lists', n: 'Linked List', e: '🔗', c: '#ec4899' },
      { t: 'Queue in data structures', n: 'Queue', e: '🎟️', c: '#14b8a6' },
      { t: 'Graphs, BFS and DFS', n: 'Graphs', e: '🕸️', c: '#64748b' },
      { t: 'Searching algorithms (linear and binary search)', n: 'Searching', e: '🔍', c: '#0ea5e9' },
      { t: 'Recursion', n: 'Recursion', e: '🪆', c: '#e11d48' },
    ],
  },
];
const ALL_TOPICS = TOPIC_GROUPS.flatMap((g) => g.topics);

const LEVELS = [
  { id: 'easy', label: 'Easy', e: '🌱', note: 'Warm-up', mult: 1, secs: 30, c: '#22c55e' },
  { id: 'medium', label: 'Medium', e: '🔥', note: 'Good challenge', mult: 1.5, secs: 25, c: '#f59e0b' },
  { id: 'hard', label: 'Hard', e: '🚀', note: 'Brain burner', mult: 2, secs: 20, c: '#ef4444' },
];
const LETTERS = ['A', 'B', 'C', 'D'];
const SHAPES = ['▲', '◆', '●', '■'];
const RANKS = [
  { n: 'Rookie', e: '🐣', min: 0 },
  { n: 'Explorer', e: '🧭', min: 100 },
  { n: 'Scientist', e: '🔬', min: 300 },
  { n: 'Genius', e: '🧠', min: 700 },
  { n: 'Legend', e: '👑', min: 1500 },
];
const TIPS = [
  'Did you know? A bolt of lightning is about 5 times hotter than the surface of the Sun.',
  'Did you know? Binary search can find one item in a million sorted items in just 20 steps.',
  'Did you know? Your body has about 37 trillion cells.',
  'Did you know? A stack works like a pile of plates: last in, first out.',
  'Did you know? Light takes about 8 minutes to travel from the Sun to Earth.',
  'Did you know? Plants make the oxygen you breathe using sunlight.',
];
const CONF_COLORS = ['#00c2a8', '#ffc93c', '#ff6b6b', '#3b82f6', '#a855f7', '#22c55e'];

/* ---------------- small helpers ---------------- */
const loadHistory = () => {
  try {
    const h = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(h) ? h : [];
  } catch {
    return [];
  }
};
const saveHistory = (h) => {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(0, 30)));
  } catch {
    /* storage may be blocked: the quiz still works */
  }
};

let audioCtx = null;
const sfx = (kind) => {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = audioCtx || new AC();
    const ctx = audioCtx;
    const tone = (f, t0, d, type = 'sine', v = 0.12) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t0);
      g.gain.exponentialRampToValueAtTime(v, ctx.currentTime + t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t0 + d);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(ctx.currentTime + t0);
      o.stop(ctx.currentTime + t0 + d + 0.05);
    };
    if (kind === 'right') {
      tone(660, 0, 0.14);
      tone(880, 0.12, 0.22);
    } else if (kind === 'wrong') {
      tone(220, 0, 0.18, 'sawtooth', 0.08);
      tone(160, 0.15, 0.25, 'sawtooth', 0.08);
    } else if (kind === 'win') {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.28));
    } else if (kind === 'tick') {
      tone(520, 0, 0.05, 'square', 0.04);
    }
  } catch {
    /* sound is optional */
  }
};

function Confetti({ n = 40 }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        dur: 1.6 + Math.random() * 1.4,
        rot: Math.random() * 720 - 360,
        size: 6 + Math.random() * 7,
        color: CONF_COLORS[i % CONF_COLORS.length],
        round: Math.random() > 0.6,
      })),
    [n]
  );
  return (
    <div className="qz-confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <i
          key={i}
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size * (p.round ? 1 : 0.55),
            background: p.color,
            borderRadius: p.round ? '50%' : 2,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.dur}s`,
            '--rot': `${p.rot}deg`,
          }}
        />
      ))}
    </div>
  );
}

function Sci({ mood = 'happy', size = 64 }) {
  return (
    <svg className={`qz-sci ${mood}`} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="24" fill="#00c2a8" />
      <rect x="12" y="4" width="4" height="8" rx="2" fill="#142433" />
      <circle cx="14" cy="4" r="3" fill="#ffc93c" />
      <rect x="10" y="14" width="28" height="22" rx="8" fill="#142433" />
      {mood === 'sad' ? (
        <>
          <rect x="15" y="22" width="6" height="2.6" rx="1.3" fill="#00c2a8" />
          <rect x="27" y="22" width="6" height="2.6" rx="1.3" fill="#00c2a8" />
          <path d="M18 33 Q24 28 30 33" stroke="#00c2a8" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </>
      ) : mood === 'think' ? (
        <>
          <circle cx="18" cy="24" r="3.2" fill="#00c2a8" />
          <circle cx="30" cy="22" r="3.2" fill="#00c2a8" />
          <rect x="19" y="31" width="10" height="3" rx="1.5" fill="#00c2a8" />
        </>
      ) : (
        <>
          <path d="M15 25 Q18 20 21 25" stroke="#00c2a8" strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <path d="M27 25 Q30 20 33 25" stroke="#00c2a8" strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <path d="M17 30 Q24 38 31 30" stroke="#00c2a8" strokeWidth="2.8" fill="none" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

const fmtDate = (ts) => new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const rankFor = (xp) => {
  let i = 0;
  RANKS.forEach((r, k) => { if (xp >= r.min) i = k; });
  const cur = RANKS[i];
  const nxt = RANKS[i + 1];
  return { cur, nxt, pct: nxt ? Math.round(((xp - cur.min) / (nxt.min - cur.min)) * 100) : 100 };
};
const enterFs = () => {
  try {
    const el = document.documentElement;
      if (getSettings().quizFullscreen && !document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => {});
  } catch { /* full screen is optional */ }
};
const leaveFs = () => {
  try {
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  } catch { /* ignore */ }
};

function Quiz() {
  const [phase, setPhase] = useState('setup'); // setup | loading | play | done
  const [group, setGroup] = useState('science');
  const [topic, setTopic] = useState('');
  const [topicName, setTopicName] = useState('');
  const [topicColor, setTopicColor] = useState('#00c2a8');
  const [topicEmoji, setTopicEmoji] = useState('✨');
  const [difficulty, setDifficulty] = useState(getSettings().quizDifficulty.toLowerCase());
  const [count, setCount] = useState(getSettings().quizCount);
  const [timerOn, setTimerOn] = useState(false);
  const [fsPref, setFsPref] = useState(true);
  const [isFs, setIsFs] = useState(false);
  const [muted, setMuted] = useState(!getSettings().quizSound);
  const [questions, setQuestions] = useState([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState(null); // null = not answered, -1 = time up
  const [results, setResults] = useState([]); // {picked, correct, xp, secs}
  const [streak, setStreak] = useState(0);
  const [xpPop, setXpPop] = useState(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [error, setError] = useState('');
  const [history, setHistory] = useState(loadHistory);
  const [shown, setShown] = useState(0); // animated score on results
  const [loadMsg, setLoadMsg] = useState(0);

  const qStart = useRef(0);
  const level = LEVELS.find((l) => l.id === difficulty);
  const q = questions[idx];
  const answered = picked !== null;

  const play = useCallback((k) => { if (!muted) sfx(k); }, [muted]);

  /* ---------- keep our full screen flag in sync with the browser ---------- */
  useEffect(() => {
    const on = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  useEffect(() => () => leaveFs(), []); // leaving the page ends full screen

  const toggleFs = () => (document.fullscreenElement ? leaveFs() : enterFs());

  const pickTopic = (tp) => {
    setTopic(tp.t);
    setTopicName(tp.n);
    setTopicColor(tp.c);
    setTopicEmoji(tp.e);
    setError('');
  };

  /* ---------- start a quiz ---------- */
  const start = async (t = topic, name = topicName) => {
    const clean = t.trim();
    if (!clean) {
      setError('Pick a topic card, or type your own topic.');
      return;
    }
    setError('');
    if (fsPref) enterFs(); // must run inside the click, before any await
    setTopic(clean);
    setTopicName(name || clean);
    setPhase('loading');
    setLoadMsg(0);
    try {
      const { data } = await axios.post(`${API_URL}/generate`, { topic: clean, difficulty, count });
      setQuestions(data.questions);
      setIdx(0);
      setPicked(null);
      setResults([]);
      setStreak(0);
      setXpPop(null);
      setTimeLeft(level.secs);
      qStart.current = Date.now();
      setPhase('play');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not reach the server. Is it running?');
      setPhase('setup');
      leaveFs();
    }
  };

  const surprise = () => {
    pickTopic(ALL_TOPICS[Math.floor(Math.random() * ALL_TOPICS.length)]);
  };

  const backToSetup = () => {
    leaveFs();
    setPhase('setup');
  };

  /* ---------- rotating loading messages ---------- */
  useEffect(() => {
    if (phase !== 'loading') return undefined;
    const id = setInterval(() => setLoadMsg((m) => m + 1), 1800);
    return () => clearInterval(id);
  }, [phase]);

  /* ---------- answering ---------- */
  const lock = useCallback(
    (choice) => {
      if (picked !== null || !q) return;
      const secs = Math.round((Date.now() - qStart.current) / 100) / 10;
      const ok = choice === q.answerIndex;
      let gained = 0;
      let st = 0;
      if (ok) {
        st = streak + 1;
        gained = Math.round(10 * level.mult) + Math.min(st - 1, 4) * 2 + (timerOn ? Math.round((timeLeft / level.secs) * 5) : 0);
      }
      setStreak(st);
      setPicked(choice);
      setXpPop(ok ? gained : null);
      setResults((r) => [...r, { picked: choice, correct: ok, xp: gained, secs }]);
      play(ok ? 'right' : 'wrong');
    },
    [picked, q, streak, level, timerOn, timeLeft, play]
  );

  /* ---------- timer ---------- */
  useEffect(() => {
    if (phase !== 'play' || !timerOn || answered) return undefined;
    const id = setInterval(() => {
      setTimeLeft((t) => Math.max(0, +(t - 0.1).toFixed(1)));
    }, 100);
    return () => clearInterval(id);
  }, [phase, timerOn, answered, idx]);

  useEffect(() => {
    if (phase === 'play' && timerOn && !answered && timeLeft <= 0) lock(-1);
    if (phase === 'play' && timerOn && !answered && timeLeft > 0 && timeLeft <= 5 && Math.abs(timeLeft - Math.round(timeLeft)) < 0.06) play('tick');
  }, [timeLeft, phase, timerOn, answered, lock, play]);

  const next = useCallback(() => {
    if (picked === null) return;
    if (idx + 1 < questions.length) {
      setIdx((i) => i + 1);
      setPicked(null);
      setXpPop(null);
      setTimeLeft(level.secs);
      qStart.current = Date.now();
    } else {
      setPhase('done');
    }
  }, [picked, idx, questions.length, level]);

  /* ---------- keyboard shortcuts ---------- */
  useEffect(() => {
    if (phase !== 'play') return undefined;
    const onKey = (e) => {
      const k = e.key.toLowerCase();
      const map = { a: 0, b: 1, c: 2, d: 3, 1: 0, 2: 1, 3: 2, 4: 3 };
      if (!answered && k in map) lock(map[k]);
      else if (answered && (k === 'enter' || k === ' ' || k === 'arrowright')) {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, answered, lock, next]);

  /* ---------- results numbers ---------- */
  const total = questions.length;
  const score = results.filter((r) => r.correct).length;
  const pct = total ? Math.round((score / total) * 100) : 0;
  const totalXp = results.reduce((s, r) => s + r.xp, 0);
  const bestStreak = results.reduce((b, r) => { const cur = r.correct ? (b.cur + 1) : 0; return { cur, best: Math.max(b.best, cur) }; }, { cur: 0, best: 0 }).best;
  const avgSecs = results.length ? Math.round((results.reduce((s, r) => s + r.secs, 0) / results.length) * 10) / 10 : 0;
  const stars = pct >= 90 ? 3 : pct >= 60 ? 2 : pct >= 30 ? 1 : 0;

  useEffect(() => {
    if (phase !== 'done') return undefined;
    play(pct >= 60 ? 'win' : 'wrong');
    const entry = { topic: topicName, difficulty, score, total, xp: totalXp, streak: bestStreak, date: Date.now() };
    saveQuiz({ topic: topicName, difficulty, score, total, xp: totalXp, streak: bestStreak });
    const h = [entry, ...loadHistory()];
    saveHistory(h);
    setHistory(h.slice(0, 30));
    setShown(0);
    let raf;
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / 1100);
      setShown(Math.round(p * pct));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const lifetimeXp = history.reduce((s, h) => s + (h.xp || 0), 0);
  const bestEver = history.reduce((b, h) => Math.max(b, h.streak || 0), 0);
  const rank = rankFor(lifetimeXp);

  /* the full-screen arena is drawn on top of the whole app (portal to <body>) */
  const arena = (children) =>
    createPortal(
      <div className="qz-arena" style={{ '--ac': topicColor }}>
        <div className="qz-bg" aria-hidden="true">
          <span className="b1" /><span className="b2" /><span className="b3" />
          {['⚛️', '🧪', '🔬', '💡', '🧬', '🪐', '🧲', '📐'].map((e, i) => (
            <em key={i} style={{ left: `${6 + i * 12.5}%`, animationDelay: `${-i * 2.3}s`, animationDuration: `${16 + (i % 4) * 3}s` }}>{e}</em>
          ))}
        </div>
        {children}
      </div>,
      document.body
    );

  const tools = (
    <>
      <button className="qz-ic" onClick={() => setMuted((m) => !m)} title={muted ? 'Sound off' : 'Sound on'}>{muted ? '🔇' : '🔊'}</button>
      <button className="qz-ic" onClick={toggleFs} title={isFs ? 'Exit full screen' : 'Full screen'}>{isFs ? '🗗' : '⛶'}</button>
    </>
  );

  /* ================= LOADING ================= */
  if (phase === 'loading') {
    const msgs = ['Sci is writing your questions…', 'Mixing up some tricky options…', 'Checking the answers twice…', 'Almost ready…'];
    return arena(
      <div className="qz-center">
        <div className="qz-orbit">
          {['⚛️', '🧪', '💡', '🔬'].map((e, i) => (
            <div className="o" key={i} style={{ animationDelay: `${-i * 1.75}s` }}><i style={{ animationDelay: `${-i * 1.75}s` }}>{e}</i></div>
          ))}
          <div className="qz-orbit-sci"><Sci mood="think" size={110} /></div>
        </div>
        <h2 className="qz-load-h">{msgs[loadMsg % msgs.length]}</h2>
        <div className="qz-dots"><span /><span /><span /></div>
        <p className="qz-load-p"><b>{topicEmoji} {topicName}</b> · {level.label} · {count} questions{timerOn ? ' · timer on' : ''}</p>
        <div className="qz-tip" key={loadMsg}>{TIPS[loadMsg % TIPS.length]}</div>
      </div>
    );
  }

  /* ================= PLAY ================= */
  if (phase === 'play') {
    const right = answered && picked === q.answerIndex;
    const timeUp = picked === -1;
    const frac = timerOn ? timeLeft / level.secs : (idx + (answered ? 1 : 0)) / questions.length;
    const low = timerOn && timeLeft <= 5 && !answered;
    const sciMood = !answered ? 'think' : right ? 'happy' : 'sad';
    const sciSays = !answered
      ? streak >= 2 ? `${streak} in a row! Keep going! 🔥` : 'Take your time and think it through.'
      : right ? ['Nailed it!', 'Brilliant!', 'You are on fire!', 'Spot on!'][idx % 4]
      : timeUp ? "Time's up! Let's learn from this." : "Good try! Let's see why.";
    return arena(
      <div className={`qz-play ${answered ? 'answered' : ''}`}>
        <div className={`qz-timebar ${low ? 'low' : ''}`}><div style={{ width: `${Math.max(0, frac) * 100}%` }} /></div>

        <header className="qz-bar">
          <button className="qz-quit" onClick={backToSetup}>✕ Quit</button>
          <div className="qz-bar-mid">
            <span className="qz-chip-topic">{topicEmoji} {topicName}</span>
            <span className="qz-chip-lv">{level.e} {level.label}</span>
          </div>
          <div className="qz-bar-r">
            <div className="qz-stat">Q <b>{idx + 1}</b>/{questions.length}</div>
            <div className="qz-stat gold">⭐ <b>{totalXp}</b></div>
            <div className={`qz-stat fire ${streak >= 2 ? 'on' : ''}`}>🔥 <b>{streak}</b></div>
            {timerOn && <div className={`qz-stat clock ${low ? 'low' : ''}`}>⏱ <b>{Math.ceil(timeLeft)}</b></div>}
            {tools}
          </div>
        </header>

        {right && <Confetti key={`c${idx}`} n={36} />}

        <main className="qz-stage">
          <div className="qz-sci-row">
            <Sci mood={sciMood} size={58} />
            <div className="qz-bubble">{sciSays}</div>
          </div>

          <div className="qz-qcard" key={`q${idx}`}>
            <div className="qz-qno">Question {idx + 1}</div>
            <h2>{q.question}</h2>
          </div>

          <div className={`qz-tiles ${answered && !right ? 'shake' : ''}`} key={`o${idx}`}>
            {q.options.map((o, i) => {
              let cls = `qz-tile t${i}`;
              if (answered) {
                if (i === q.answerIndex) cls += ' right';
                else if (i === picked) cls += ' wrong';
                else cls += ' dim';
              }
              return (
                <button key={i} className={cls} style={{ animationDelay: `${i * 80}ms` }} onClick={() => lock(i)} disabled={answered}>
                  <span className="qz-shape">{SHAPES[i]}</span>
                  <span className="qz-tile-text">{o}</span>
                  <span className="qz-key">{LETTERS[i]}</span>
                  {answered && i === q.answerIndex && <span className="qz-mark">✓</span>}
                  {answered && i === picked && i !== q.answerIndex && <span className="qz-mark">✗</span>}
                </button>
              );
            })}
          </div>
          {!answered && <div className="qz-keys">Press A, B, C or D on your keyboard</div>}
        </main>

        {answered && (
          <footer className={`qz-feedback ${right ? 'ok' : 'no'}`}>
            <div className="qz-fb-icon">{right ? '🎉' : timeUp ? '⏰' : '🤔'}</div>
            <div className="qz-fb-text">
              <div className="qz-fb-head">
                <b>{right ? 'Correct!' : timeUp ? "Time's up!" : 'Not quite'}</b>
                {right && xpPop !== null && <span className="qz-xp">+{xpPop} XP</span>}
              </div>
              {!right && <div className="qz-fb-ans">The answer is <b>{LETTERS[q.answerIndex]}. {q.options[q.answerIndex]}</b></div>}
              {q.explanation && <p>{q.explanation}</p>}
            </div>
            <button className="qz-next" onClick={next}>{idx + 1 === questions.length ? 'See results →' : 'Next →'}<small>Enter</small></button>
          </footer>
        )}
      </div>
    );
  }

  /* ================= RESULTS ================= */
  if (phase === 'done') {
    const R = 56;
    const C = 2 * Math.PI * R;
    const ringColor = pct >= 80 ? '#2ee6c5' : pct >= 50 ? '#ffc93c' : '#ff6b6b';
    const msg = pct === 100 ? 'Perfect score! 🏆' : pct >= 80 ? 'Brilliant work! 🌟' : pct >= 50 ? 'Good going! Keep it up 👍' : 'Keep practising, you will get there 💪';
    const badges = [
      { e: '🏆', n: 'Perfect', d: 'All answers right', on: pct === 100 },
      { e: '🔥', n: 'On fire', d: '4 right in a row', on: bestStreak >= 4 },
      { e: '⚡', n: 'Speedster', d: 'Avg under 8s (timer on)', on: timerOn && avgSecs < 8 && score > 0 },
      { e: '🧠', n: 'Brainiac', d: 'Hard quiz, 80%+', on: difficulty === 'hard' && pct >= 80 },
    ];
    return arena(
      <div className="qz-done">
        {pct >= 60 && <Confetti key="done" n={90} />}
        <header className="qz-bar">
          <button className="qz-quit" onClick={backToSetup}>← Back to quizzes</button>
          <div className="qz-bar-mid"><span className="qz-chip-topic">{topicEmoji} {topicName}</span><span className="qz-chip-lv">{level.e} {level.label}</span></div>
          <div className="qz-bar-r">{tools}</div>
        </header>

        <div className="qz-done-grid">
          <section className="qz-sum">
            <div className="qz-stars">
              {[0, 1, 2].map((i) => (
                <span key={i} className={i < stars ? 'on' : ''} style={{ animationDelay: `${0.5 + i * 0.25}s` }}>★</span>
              ))}
            </div>
            <svg width="190" height="190" viewBox="0 0 150 150" aria-hidden="true">
              <circle cx="75" cy="75" r={R} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="13" />
              <circle cx="75" cy="75" r={R} fill="none" stroke={ringColor} strokeWidth="13" strokeLinecap="round" strokeDasharray={`${(shown / 100) * C} ${C}`} transform="rotate(-90 75 75)" />
              <text x="75" y="72" textAnchor="middle" fontSize="30" fontWeight="800" fill="#fff">{score}/{total}</text>
              <text x="75" y="94" textAnchor="middle" fontSize="15" fontWeight="700" fill="#b9c6e4">{shown}%</text>
            </svg>
            <h2>{msg}</h2>
            <div className="qz-resgrid">
              <div><b>⭐ {totalXp}</b><span>XP earned</span></div>
              <div><b>🔥 {bestStreak}</b><span>best streak</span></div>
              <div><b>⏱️ {avgSecs}s</b><span>avg / question</span></div>
            </div>
            <div className="qz-rankbox">
              <div><span>{rank.cur.e}</span> <b>{rank.cur.n}</b> <small>{lifetimeXp} XP total</small></div>
              <div className="qz-rankbar"><i style={{ width: `${rank.pct}%` }} /></div>
              <small>{rank.nxt ? `${rank.nxt.min - lifetimeXp} XP to ${rank.nxt.e} ${rank.nxt.n}` : 'Top rank reached!'}</small>
            </div>
            <div className="qz-badges">
              {badges.map((b) => (
                <div key={b.n} className={`qz-badge ${b.on ? 'on' : ''}`} title={b.d}>
                  <span>{b.e}</span><b>{b.n}</b><small>{b.on ? 'Earned!' : b.d}</small>
                </div>
              ))}
            </div>
            <div className="qz-actions">
              <button className="qz-next" onClick={() => start(topic, topicName)}>Play again (new questions)</button>
              <button className="qz-ghost" onClick={backToSetup}>New topic</button>
            </div>
          </section>

          <section className="qz-review">
            <h3>Review your answers</h3>
            {questions.map((qq, i) => {
              const r = results[i];
              const ok = r && r.correct;
              return (
                <div key={i} className={`qz-rev ${ok ? 'ok' : 'no'}`} style={{ animationDelay: `${i * 60}ms` }}>
                  <div className="qz-rev-q"><span>{ok ? '✓' : '✗'}</span> {i + 1}. {qq.question}</div>
                  {!ok && <div className="qz-rev-a">{r && r.picked === -1 ? 'Time ran out' : `Your answer: ${qq.options[r ? r.picked : 0]}`}</div>}
                  <div className="qz-rev-c">Correct: {qq.options[qq.answerIndex]}</div>
                  {qq.explanation && <div className="qz-rev-e">💡 {qq.explanation}</div>}
                </div>
              );
            })}
          </section>
        </div>
      </div>
    );
  }

  /* ================= SETUP ================= */
  const grp = TOPIC_GROUPS.find((g) => g.id === group);
  return (
    <div className="quiz">
      <section className="qz-hero">
        <div className="qz-hero-bg" aria-hidden="true">
          {['⚛️', '🧪', '💡', '🧬', '🪐', '🧲'].map((e, i) => <em key={i} style={{ left: `${8 + i * 17}%`, animationDelay: `${-i * 1.7}s` }}>{e}</em>)}
        </div>
        <div className="qz-hero-main">
          <Sci mood="happy" size={104} />
          <div className="qz-hero-text">
            <h1>AI Quiz Arena</h1>
            <div className="qz-bubble">{history.length ? 'Welcome back! Ready to beat your best?' : "Hi, I'm Sci! Pick a topic and I'll write your quiz."}</div>
          </div>
        </div>
        <div className="qz-hero-stats">
          <div><b>{history.length}</b><span>quizzes taken</span></div>
          <div><b>{lifetimeXp}</b><span>total XP ⭐</span></div>
          <div><b>{bestEver}</b><span>best streak 🔥</span></div>
          <div className="qz-rank">
            <b>{rank.cur.e} {rank.cur.n}</b>
            <div className="qz-rankbar"><i style={{ width: `${rank.pct}%` }} /></div>
            <span>{rank.nxt ? `${rank.nxt.min - lifetimeXp} XP to ${rank.nxt.n}` : 'Top rank!'}</span>
          </div>
        </div>
      </section>

      <div className="qz-layout">
        <div className="qz-left">
          <div className="qz-card">
            <div className="qz-sec-head">
              <h3>1 · Choose a topic</h3>
              <button className="qz-chip dice" onClick={surprise}>🎲 Surprise me</button>
            </div>
            <div className="qz-tabs">
              {TOPIC_GROUPS.map((g) => (
                <button key={g.id} className={group === g.id ? 'on' : ''} onClick={() => setGroup(g.id)}>{g.label}</button>
              ))}
            </div>
            <div className="qz-topics">
              {grp.topics.map((tp, i) => (
                <button
                  key={tp.n}
                  className={`qz-topic ${topic === tp.t ? 'on' : ''}`}
                  style={{ '--c': tp.c, animationDelay: `${i * 35}ms` }}
                  onClick={() => pickTopic(tp)}
                >
                  <span className="qz-topic-e">{tp.e}</span>
                  <b>{tp.n}</b>
                  {topic === tp.t && <i className="qz-tick">✓</i>}
                </button>
              ))}
            </div>
            <div className="qz-or"><span>or type any topic</span></div>
            <input
              className="qz-input"
              value={topic}
              maxLength={120}
              placeholder="e.g. Photosynthesis, Newton's third law, Merge sort…"
              onChange={(e) => { setTopic(e.target.value); setTopicName(e.target.value); setTopicColor('#00c2a8'); setTopicEmoji('✨'); }}
              onKeyDown={(e) => e.key === 'Enter' && start()}
            />
          </div>

          {history.length > 0 && (
            <div className="qz-card">
              <div className="qz-sec-head">
                <h3>Recent quizzes</h3>
                <button className="qz-link" onClick={() => { saveHistory([]); setHistory([]); }}>Clear</button>
              </div>
              <div className="qz-hist">
                {history.slice(0, 5).map((h, i) => {
                  const p = Math.round((h.score / h.total) * 100);
                  return (
                    <div key={i} className="qz-hist-row">
                      <div className="qz-hist-name"><b>{h.topic}</b><small>{h.difficulty} · {fmtDate(h.date)}</small></div>
                      <div className="qz-hist-bar"><div style={{ width: `${p}%`, background: p >= 80 ? '#00c2a8' : p >= 50 ? '#ffc93c' : '#ff6b6b' }} /></div>
                      <div className="qz-hist-score">{h.score}/{h.total}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <aside className="qz-side">
          <div className="qz-card qz-settings">
            <h3>2 · Set the challenge</h3>
            <div className="qz-levels">
              {LEVELS.map((l) => (
                <button key={l.id} className={`qz-level ${difficulty === l.id ? 'on' : ''}`} style={{ '--c': l.c }} onClick={() => setDifficulty(l.id)}>
                  <span className="qz-level-e">{l.e}</span>
                  <span className="qz-level-t"><b>{l.label}</b><small>{l.note} · ×{l.mult} XP</small></span>
                </button>
              ))}
            </div>

            <div className="qz-label">Questions</div>
            <div className="qz-seg">
              {[5, 10].map((n) => (
                <button key={n} className={count === n ? 'on' : ''} onClick={() => setCount(n)}>{n}</button>
              ))}
            </div>

            <button className={`qz-switch ${timerOn ? 'on' : ''}`} onClick={() => setTimerOn((v) => !v)} aria-pressed={timerOn}>
              <i /><span>Race the clock ⏱️ {timerOn ? `· ${level.secs}s each` : ''}</span>
            </button>
            <button className={`qz-switch ${fsPref ? 'on' : ''}`} onClick={() => setFsPref((v) => !v)} aria-pressed={fsPref}>
              <i /><span>Open in full screen ⛶</span>
            </button>

            {topicName && <div className="qz-picked" style={{ '--c': topicColor }}>{topicEmoji} <b>{topicName}</b></div>}
            {error && <div className="qz-error">{error}</div>}
            <button className="qz-go big" onClick={() => start()}>Start quiz 🚀</button>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default Quiz;