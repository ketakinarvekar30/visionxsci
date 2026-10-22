const mongoose = require('mongoose');

const lessonSchema = new mongoose.Schema({
  topicId: { type: String, required: true },
  title: { type: String, default: '' },
  track: { type: String, default: '' },
  step: { type: Number, default: 0 },
  totalSteps: { type: Number, default: 1 },
  done: { type: Boolean, default: false },
  updatedAt: { type: Date, default: Date.now },
}, { _id: false });

const quizSchema = new mongoose.Schema({
  topic: String,
  difficulty: String,
  score: Number,
  total: Number,
  xp: Number,
  streak: Number,
  date: { type: Date, default: Date.now },
}, { _id: false });

const progressSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  activeDays: { type: [String], default: [] },   // 'YYYY-MM-DD' (one entry per day the user was active)
  daily: { type: [{ day: String, xp: { type: Number, default: 0 }, steps: { type: Number, default: 0 }, _id: false }], default: [] },
  lessons: { type: [lessonSchema], default: [] },
  lastLessonId: { type: String, default: '' },
  quizzes: { type: [quizSchema], default: [] },
  xp: { type: Number, default: 0 },
  bestStreak: { type: Number, default: 0 },
}, { timestamps: true });

module.exports = mongoose.model('Progress', progressSchema);