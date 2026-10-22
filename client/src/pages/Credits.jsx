import './Credits.css';

const MODELS = [
  {
    title: 'Jellyfish',
    author: 'Paletta',
    authorUrl: 'https://sketchfab.com/paletta',
    url: 'https://sketchfab.com/3d-models/jellyfish-1bb631ef54f04af3a022e6b79e718c0c',
    license: 'CC-BY-4.0',
    licenseUrl: 'http://creativecommons.org/licenses/by/4.0/',
    usedIn: 'Life on Earth',
    emoji: '🪼',
  },
  {
    title: 'Red Eyed Tree Frog',
    author: 'MadeByYeshe',
    authorUrl: 'https://sketchfab.com/MadeByYeshe',
    url: 'https://sketchfab.com/3d-models/red-eyed-tree-frog-8540e81fe3bd475e8edd7597ca9ee0ea',
    license: 'CC-BY-NC-ND-4.0',
    licenseUrl: 'http://creativecommons.org/licenses/by-nc-nd/4.0/',
    usedIn: 'Life on Earth',
    emoji: '🐸',
    note: 'Used for non-commercial, educational purposes only.',
  },
  {
    title: 'toon Dinosaur creature 3',
    author: 'chuckcg',
    authorUrl: 'https://sketchfab.com/chuckcg',
    url: 'https://sketchfab.com/3d-models/toon-dinosaur-creature-3-8685e8c6eff34d6c891509df7dbe311a',
    license: 'CC-BY-4.0',
    licenseUrl: 'http://creativecommons.org/licenses/by/4.0/',
    usedIn: 'Life on Earth',
    emoji: '🦕',
  },
  {
    title: 'Ecorche - Anatomy study',
    author: 'Beatriz Gomez Santamaria',
    authorUrl: 'https://sketchfab.com/BeatrizGomez',
    url: 'https://sketchfab.com/3d-models/ecorche-anatomy-study-e402d3d541eb4b199c57d5410f5d3c57',
    license: 'CC-BY-4.0',
    licenseUrl: 'http://creativecommons.org/licenses/by/4.0/',
    usedIn: 'My Body',
    emoji: '🫀',
  },
];

const TECH = [
  ['React & Vite', 'Front-end app'],
  ['Three.js, React Three Fiber & Drei', '3D scenes and interactions'],
  ['Node.js, Express & MongoDB Atlas', 'Server, login and saved progress'],
  ['Google Gemini', 'AI Tutor and AI Quiz questions'],
  ['YouTube Data API', 'Video suggestions in the AI Tutor'],
  ['Sketchfab', 'Source of the 3D models above'],
];

function Credits() {
  return (
    <div className="credits">
      <h1>Credits</h1>
      <p className="cr-sub">VisionXSci stands on the work of many creators. Thank you to everyone below.</p>

      <h2>3D models</h2>
      <div className="cr-grid">
        {MODELS.map((m) => (
          <div className="cr-card" key={m.title}>
            <div className="cr-emoji">{m.emoji}</div>
            <div className="cr-body">
              <h3>{m.title}</h3>
              <p>
                by <a href={m.authorUrl} target="_blank" rel="noreferrer">{m.author}</a>
              </p>
              <p className="cr-meta">
                Used in <b>{m.usedIn}</b> · licensed under{' '}
                <a href={m.licenseUrl} target="_blank" rel="noreferrer">{m.license}</a>
              </p>
              {m.note && <p className="cr-note">{m.note}</p>}
              <a className="cr-link" href={m.url} target="_blank" rel="noreferrer">View on Sketchfab →</a>
            </div>
          </div>
        ))}
      </div>

      <h2>Built with</h2>
      <div className="cr-tech">
        {TECH.map(([name, what]) => (
          <div key={name}><b>{name}</b><span>{what}</span></div>
        ))}
      </div>

      <p className="cr-foot">
        VisionXSci is a final-year diploma project made for learning. 3D models are © their respective authors and used under the licenses shown.
      </p>
    </div>
  );
}

export default Credits;