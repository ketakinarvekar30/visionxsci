import axios from 'axios';

const API = `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/progress`;

// reads the login token that AuthContext already stores
const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

export const getProgress = async () => {
  const { data } = await axios.get(API, { headers: headers() });
  return data;
};

// "fire and forget": if saving fails, the lesson or quiz must still keep working
export const saveLesson = (lesson) => {
  axios.post(`${API}/lesson`, lesson, { headers: headers() }).catch(() => {});
};

export const saveQuiz = (result) => {
  axios.post(`${API}/quiz`, result, { headers: headers() }).catch(() => {});
};