import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Dashboard from './pages/Dashboard';
import ComingSoon from './pages/AiTutor';
import Settings from './pages/Settings';
import ScienceLab from './pages/ScienceLab';
import AiTutor from './pages/AiTutor';
import PlayZone from './pages/PlayZone';
import Quiz from './pages/Quiz';
import Credits from './pages/Credits';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/signup" element={<Signup />} />

          <Route element={<Layout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/algo-visualizer" element={<ScienceLab key="algo" section="algo" />} />
            <Route path="/ds-visualizer" element={<ScienceLab key="ds" section="ds" />} />
            <Route path="/science-lab" element={<ScienceLab />} />
            <Route path="/ai-tutor" element={<AiTutor />} />
            <Route path="/quiz" element={<Quiz />} />
            <Route path="/settings" element={<Settings />} />
           <Route path="/play-zone" element={<PlayZone />} />
           <Route path="/credits" element={<Credits />} />

          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;