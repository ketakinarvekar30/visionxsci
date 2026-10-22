import axios from 'axios';

const API_URL = `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/tutor`;

// options: { style: 'short' | 'simple' | 'detailed', grade: 'Std 8' }
export const askTutor = (message, options = {}) => axios.post(`${API_URL}/ask`, { message, ...options });