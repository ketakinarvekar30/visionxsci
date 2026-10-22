import axios from 'axios';
import { getSettings } from '../lib/settingsStore';
const API = `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/progress`;

// reads the login token that AuthContext already stores
const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

export const getProgress = async () => {
  const { data } = await axios.get(API, { headers: headers() });
  // use the daily goals chosen in Settings (steps, quizzes, XP)
  const s = getSettings();
  const wanted = [s.goalSteps, s.goalQuizzes, s.goalXp];
  if (Array.isArray(data.goal)) {
    data.goal = data.goal.map((g, i) => {
      const need = Math.max(1, Number(wanted[i]) || g.need);
      return { ...g, need, done: g.have >= need };
    });
  }
  return data;
};

// "fire and forget": if saving fails, the lesson or quiz must still keep working
export const saveLesson = (lesson) => {
  axios.post(`${API}/lesson`, lesson, { headers: headers() }).catch(() => {});
};

export const saveQuiz = (result) => {
  axios.post(`${API}/quiz`, result, { headers: headers() }).catch(() => {});
};