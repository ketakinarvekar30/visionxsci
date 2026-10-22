import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { signup } from '../api/auth';
import './Login.css';

function Signup() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await signup({ name, email, password });
      setSuccess('Account created! Redirecting to login...');
      setTimeout(() => navigate('/'), 1500);
    } catch (err) {
      setError(err.response?.data?.message || 'Signup failed');
    }
  };

  return (
    <div className="login-page">
      <div className="atom">
        <div className="orbit o1"><div className="electron e1"></div></div>
        <div className="orbit o2"><div className="electron e2"></div></div>
        <div className="orbit o3"><div className="electron e3"></div></div>
        <div className="nucleus"></div>
      </div>

      <div className="brand"><span className="dot"></span> VisionXSci</div>
      <h1>Start your science journey.</h1>
      <p className="sub">Create a free account to unlock 3D labs, visualizers, and your AI tutor.</p>

      <form onSubmit={handleSubmit}>
        <div>
          <label>Full name</label>
          <input
            type="text"
            placeholder="Your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
        <div>
          <label>Email</label>
          <input
            type="email"
            placeholder="you@school.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div>
          <label>Password</label>
          <input
            type="password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        {error && <p className="error-msg">{error}</p>}
        {success && <p className="error-msg" style={{ color: '#15803d', background: '#f0fdf4' }}>{success}</p>}

        <button className="primary" type="submit">Create account</button>
      </form>

      <p className="foot">
        Already have an account? <Link to="/">Log in</Link>
      </p>

      <div className="tags">
        <span className="tag t1">Physics</span>
        <span className="tag t2">Chemistry</span>
        <span className="tag t3">Biology</span>
        <span className="tag t4">DSA</span>
      </div>
    </div>
  );
}

export default Signup;