const express = require('express');
const auth = require('../middleware/auth');
const Progress = require('../models/Progress');

const router = express.Router();
router.use(auth);

/* ---------- date helpers (YYYY-MM-DD, server local time) ---------- */
const dayKey = (d = new Date()) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
};
const shift = (d, days) => {
  const n = new Date(d);
  n.setDate(n.getDate() + days);
  return n;
};

const getDoc = async (userId) =>
  (await Progress.findOne({ user: userId })) || (await Progress.create({ user: userId }));

/* record activity for today: keeps the streak days and the per-day numbers */
const bump = (doc, { xp = 0, steps = 0 }) => {
  const today = dayKey();
  if (!doc.activeDays.includes(today)) doc.activeDays.push(today);
  if (doc.activeDays.length > 400) doc.activeDays = doc.activeDays.slice(-400);

  let d = doc.daily.find((x) => x.day === today);
  if (!d) {
    doc.daily.push({ day: today, xp: 0, steps: 0 });
    d = doc.daily[doc.daily.length - 1];
  }
  d.xp += xp;
  d.steps += steps;
  if (doc.daily.length > 120) doc.daily = doc.daily.slice(-120);
};

const calcStreak = (days) => {
  const set = new Set(days);
  let cursor = new Date();
  if (!set.has(dayKey(cursor))) cursor = shift(cursor, -1);
  let n = 0;
  while (set.has(dayKey(cursor))) {
    n += 1;
    cursor = shift(cursor, -1);
  }
  return n;
};

const GOAL = { steps: 3, quizzes: 1, xp: 50 };

/* ---------- GET /api/progress : everything the dashboard shows ---------- */
router.get('/', async (req, res) => {
  try {
    const doc = await getDoc(req.userId);
    const byDay = new Map(doc.daily.map((d) => [d.day, d]));
    const now = new Date();
    const todayKey = dayKey(now);
    const monday = shift(now, -((now.getDay() + 6) % 7));

    // 5-week heatmap, Monday first. level: 0 none, 1-3 more active, -1 future
    const heat = [];
    for (let r = 0; r < 5; r += 1) {
      const row = [];
      for (let c = 0; c < 7; c += 1) {
        const date = shift(monday, (r - 4) * 7 + c);
        const key = dayKey(date);
        if (key > todayKey) { row.push({ level: -1 }); continue; }
        const d = byDay.get(key);
        const score = d ? d.steps + d.xp / 10 : 0;
        const level = score <= 0 ? 0 : score < 4 ? 1 : score < 8 ? 2 : 3;
        row.push({ level, today: key === todayKey });
      }
      heat.push(row);
    }

    // this week's chart
    const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    const week = letters.map((letter, i) => {
      const date = shift(monday, i);
      const key = dayKey(date);
      const d = byDay.get(key);
      return { letter, xp: d ? d.xp : 0, steps: d ? d.steps : 0, today: key === todayKey, future: key > todayKey };
    });

    // today's goal
    const t = byDay.get(todayKey) || { xp: 0, steps: 0 };
    const quizzesToday = doc.quizzes.filter((q) => dayKey(new Date(q.date)) === todayKey).length;
    const goal = [
      { label: `Finish ${GOAL.steps} lesson steps`, have: Math.min(t.steps, GOAL.steps), need: GOAL.steps },
      { label: 'Take one quiz', have: Math.min(quizzesToday, GOAL.quizzes), need: GOAL.quizzes },
      { label: `Earn ${GOAL.xp} XP`, have: Math.min(t.xp, GOAL.xp), need: GOAL.xp },
    ].map((g) => ({ ...g, done: g.have >= g.need }));

    // badges
    const lessonsDone = doc.lessons.filter((l) => l.done).length;
    const streak = calcStreak(doc.activeDays);
    const badges = [
      { e: '🏆', n: 'Perfect', d: '100% on a quiz', on: doc.quizzes.some((q) => q.total > 0 && q.score === q.total) },
      { e: '🔥', n: 'On fire', d: '4 right in a row', on: doc.bestStreak >= 4 },
      { e: '📘', n: 'Starter', d: 'First lesson', on: doc.lessons.length >= 1 },
      { e: '🧪', n: 'Quizzer', d: '10 quizzes', on: doc.quizzes.length >= 10 },
      { e: '🧠', n: 'Brainiac', d: 'Hard quiz, 80%+', on: doc.quizzes.some((q) => q.difficulty === 'hard' && q.total > 0 && q.score / q.total >= 0.8) },
      { e: '🗓️', n: '7-day', d: 'Week streak', on: streak >= 7 || doc.activeDays.length >= 7 && calcStreak(doc.activeDays) >= 7 },
      { e: '🌍', n: 'Explorer', d: '10 lessons done', on: lessonsDone >= 10 },
      { e: '👑', n: 'Legend', d: '1500 XP', on: doc.xp >= 1500 },
    ];

    const last = doc.lessons.find((l) => l.topicId === doc.lastLessonId) || null;

    res.json({
      streak,
      bestStreak: doc.bestStreak,
      xp: doc.xp,
      quizzesTaken: doc.quizzes.length,
      lessonsStarted: doc.lessons.length,
      lessonsDone,
      lastLesson: last,
      startedIds: doc.lessons.map((l) => l.topicId),
      recentQuizzes: doc.quizzes.slice(-4).reverse(),
      heat,
      week,
      goal,
      badges,
    });
  } catch (err) {
    res.status(500).json({ message: 'Could not load progress', error: err.message });
  }
});

/* ---------- POST /api/progress/lesson ---------- */
router.post('/lesson', async (req, res) => {
  try {
    const { topicId, title, track, step, totalSteps } = req.body;
    if (!topicId || typeof topicId !== 'string') {
      return res.status(400).json({ message: 'topicId is required' });
    }
    const total = Math.max(1, Number(totalSteps) || 1);
    const at = Math.min(Math.max(0, Number(step) || 0), total - 1);

    const doc = await getDoc(req.userId);
    const lesson = doc.lessons.find((l) => l.topicId === topicId);
    let moved = true;
    if (!lesson) {
      doc.lessons.push({ topicId, title, track, step: at, totalSteps: total, done: at + 1 >= total });
    } else {
      moved = lesson.step !== at;
      lesson.title = title || lesson.title;
      lesson.track = track || lesson.track;
      lesson.totalSteps = total;
      lesson.step = at;
      lesson.done = lesson.done || at + 1 >= total;
      lesson.updatedAt = new Date();
    }
    doc.lastLessonId = topicId;
    bump(doc, { steps: moved ? 1 : 0 });
    await doc.save();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: 'Could not save lesson progress', error: err.message });
  }
});

/* ---------- POST /api/progress/quiz ---------- */
router.post('/quiz', async (req, res) => {
  try {
    const { topic, difficulty, score, total, xp, streak } = req.body;
    if (!topic || !Number.isFinite(score) || !Number.isFinite(total) || total < 1) {
      return res.status(400).json({ message: 'Invalid quiz result' });
    }
    const doc = await getDoc(req.userId);
    const gained = Math.max(0, Number(xp) || 0);
    doc.quizzes.push({
      topic: String(topic).slice(0, 120),
      difficulty,
      score,
      total,
      xp: gained,
      streak: Number(streak) || 0,
    });
    if (doc.quizzes.length > 100) doc.quizzes = doc.quizzes.slice(-100);
    doc.xp += gained;
    doc.bestStreak = Math.max(doc.bestStreak, Number(streak) || 0);
    bump(doc, { xp: gained });
    await doc.save();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: 'Could not save quiz result', error: err.message });
  }
});

module.exports = router;