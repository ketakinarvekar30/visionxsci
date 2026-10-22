import { useState, useContext } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { login } from '../api/auth';
import { AuthContext } from '../context/AuthContext';
import './Login.css';

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const { loginUser } = useContext(AuthContext);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await login({ email, password });
      loginUser(res.data.user, res.data.token);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed');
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
      <h1>Learn science by seeing it move.</h1>
      <p className="sub">3D labs, algorithm visualizers, and an AI tutor — built for students from grade 1 through DSA.</p>

      <form onSubmit={handleSubmit}>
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

        <button className="primary" type="submit">Log in</button>
      </form>

      <p className="foot">
        New here? <Link to="/signup">Create an account</Link>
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

export default Login;