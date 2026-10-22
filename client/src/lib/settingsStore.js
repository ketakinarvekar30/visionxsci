import { useState, useEffect, useCallback } from 'react';
import './theme.css';

// All settings live on this device (localStorage). Defaults are used for anything not saved yet.
const KEY = 'visionxsci_settings';

export const DEFAULTS = {
  // profile
  avatar: 'Robot',
  avatarColor: '#2f6bff',
  grade: 'Std 8',
  // appearance
  theme: 'light',
  accent: '#0f1c2e',
  textSize: '16',
  quality: 'auto',
  autoRotate: true,
  reduceMotion: false,
  // learning
  goalSteps: 3,
  goalQuizzes: 1,
  goalXp: 50,
  resume: true,
  highlight: true,
  autoNext: true,
  // voice and tutor
  voiceOn: true,
  voiceSpeed: 95,
  voiceName: 'auto',
  tutorStyle: 'simple',
  videos: true,
  // quiz
  quizDifficulty: 'Medium',
  quizCount: 10,
  quizFullscreen: true,
  quizSound: true,
  quizHints: false,
  // reminders
  remind: true,
  remindTime: '6:00 PM',
  streakWarn: true,
  news: false,
};

export function getSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { ...DEFAULTS, ...raw };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: settings just won't persist */
  }
  applySettings(next);
  window.dispatchEvent(new Event('visionxsci-settings'));
  return next;
}

// Puts the global settings on <html> so theme.css can react to them.
export function applySettings(s = getSettings()) {
  const root = document.documentElement;
  const systemDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = s.theme === 'dark' || (s.theme === 'system' && systemDark);
  root.setAttribute('data-theme', dark ? 'dark' : 'light');
  root.setAttribute('data-text', s.textSize === '14' ? 'small' : s.textSize === '18' ? 'large' : 'medium');
  root.setAttribute('data-motion', s.reduceMotion ? 'reduce' : 'normal');
}

// Apply once when the app starts, and follow the device if the theme is "System".
if (typeof window !== 'undefined') {
  applySettings();
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applySettings());
  }
}

// React hook: [settings, update]. update({ key: value }) saves and re-renders.
export function useSettings() {
  const [settings, setSettings] = useState(getSettings);

  useEffect(() => {
    const sync = () => setSettings(getSettings());
    window.addEventListener('visionxsci-settings', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('visionxsci-settings', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const update = useCallback((patch) => setSettings(saveSettings(patch)), []);
  return [settings, update];
}