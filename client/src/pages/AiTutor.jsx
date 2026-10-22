import { useState, useRef, useEffect, useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useSettings } from '../lib/settingsStore';
import { Avatar } from '../components/Avatar';
import { askTutor } from '../api/tutor';
import ReactMarkdown from 'react-markdown';
import './AiTutor.css';

const SUGGESTIONS = [
  'Explain photosynthesis',
  'What is Big O notation?',
  'How do magnets work?',
];

function AiTutor() {
  const [cfg] = useSettings();
  const { user } = useContext(AuthContext);
  const [messages, setMessages] = useState([
    { from: 'ai', text: "Hi, I'm Sci! Ask me anything about science, or paste a line from your textbook and I'll explain it simply." },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    if (!textareaRef.current) return;
    textareaRef.current.style.height = 'auto';
    textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
  }, [input]);

  const sendText = async (text) => {
    if (!text || loading) return;
    setMessages((m) => [...m, { from: 'user', text }]);
    setInput('');
    setLoading(true);
    try {
       const res = await askTutor(text, { style: cfg.tutorStyle, grade: cfg.grade });
      setMessages((m) => [...m, { from: 'ai', text: res.data.reply, video: res.data.video }]);
    } catch (err) {
      setMessages((m) => [...m, { from: 'ai', text: err.response?.data?.message || 'Something went wrong. Please try again.' }]);
    } finally {
      setLoading(false);
    }
  };

  const send = (e) => {
    e.preventDefault();
    sendText(input.trim());
  };

  const clearChat = () => {
    setMessages([
      { from: 'ai', text: "Hi, I'm Sci! Ask me anything about science, or paste a line from your textbook and I'll explain it simply." },
    ]);
  };

  return (
    <div className="tutor-page">
      <div className="tutor-top">
        <div className="tutor-who">
          <div className="tutor-bot">
            <svg viewBox="0 0 48 48">
              <circle cx="24" cy="24" r="24" fill="#00c2a8"/>
              <rect x="12" y="4" width="4" height="8" rx="2" fill="#142433"/>
              <circle cx="14" cy="4" r="3" fill="#ffc93c"/>
              <rect x="10" y="14" width="28" height="22" rx="8" fill="#142433"/>
              <circle cx="18" cy="24" r="3.2" fill="#00c2a8"/>
              <circle cx="30" cy="24" r="3.2" fill="#00c2a8"/>
              <rect x="17" y="30" width="14" height="4" rx="2" fill="#00c2a8"/>
            </svg>
          </div>
          <div>
            <h1>Ask Sci</h1>
            <p>Your AI science & coding tutor · online</p>
          </div>
        </div>
        <button className="tutor-clear" onClick={clearChat} type="button">Clear chat</button>
      </div>

      <div className="tutor-chat-wrap">
        <div className="tutor-chat-log">
          {messages.map((m, i) => (
            <div key={i} className={m.from === 'user' ? 'tutor-msg tutor-user' : 'tutor-msg tutor-ai'}>
                            {m.from === 'user' ? (
                <Avatar name={cfg.avatar} color={cfg.avatarColor} size={34} letter={user?.name?.[0]?.toUpperCase() || 'M'} />
              ) : (
                <div className="tutor-av">S</div>
              )}
              <div className="tutor-group">
                <div className="tutor-bub">
                  {m.from === 'ai' ? <ReactMarkdown>{m.text}</ReactMarkdown> : m.text}
                </div>
                    {m.video && cfg.videos && (
                  <>
                    <div className="tutor-video-label">
                      <svg viewBox="0 0 24 24" fill="currentColor">
                        <path d="M21.6 7.2c-.25-1-1-1.75-2-2C17.9 4.7 12 4.7 12 4.7s-5.9 0-7.6.5c-1 .25-1.75 1-2 2C2 8.9 2 12 2 12s0 3.1.4 4.8c.25 1 1 1.75 2 2 1.7.5 7.6.5 7.6.5s5.9 0 7.6-.5c1-.25 1.75-1 2-2 .4-1.7.4-4.8.4-4.8s0-3.1-.4-4.8zM10 15.5v-7l6 3.5-6 3.5z"/>
                      </svg>
                      Here's a reference video for your guidance
                    </div>
                    <div className="tutor-video">
                      <iframe
                        src={`https://www.youtube.com/embed/${m.video.videoId}`}
                        title={m.video.title}
                        allowFullScreen
                      ></iframe>
                      <div className="tutor-video-meta">
                        <b>{m.video.title}</b>{m.video.channel}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="tutor-msg tutor-ai">
              <div className="tutor-av">S</div>
              <div className="tutor-group">
                <div className="tutor-bub tutor-typing"><span></span><span></span><span></span></div>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="tutor-suggestions">
          {SUGGESTIONS.map((s) => (
            <button key={s} className="tutor-chip" type="button" onClick={() => sendText(s)}>
              {s}
            </button>
          ))}
        </div>

        <form className="tutor-input-row" onSubmit={send}>
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendText(input.trim());
              }
            }}
            placeholder="Ask a question, or paste a paragraph…"
          />
          <button className="tutor-send" type="submit" disabled={loading || !input.trim()}>
            <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 2L11 13"/>
              <path d="M22 2l-7 20-4-9-9-4 20-7z"/>
            </svg>
          </button>
        </form>
        <div className="tutor-hint">Sci can make mistakes. Check important information.</div>
      </div>
    </div>
  );
}

export default AiTutor;