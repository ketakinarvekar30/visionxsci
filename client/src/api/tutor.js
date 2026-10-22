import axios from 'axios';

const API_URL = `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/tutor`;

export const askTutor = (message) => axios.post(`${API_URL}/ask`, { message });