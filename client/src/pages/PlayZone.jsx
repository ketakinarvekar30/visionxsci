import { useState } from 'react';
import GameModal from '../modules/play-zone/GameModal';
import LeverGame from '../modules/play-zone/LeverGame';
import CircuitGame from '../modules/play-zone/CircuitGame';
import SortingRaceGame from '../modules/play-zone/SortingRaceGame';
import BinarySearchGame from '../modules/play-zone/BinarySearchGame';
import './PlayZone.css';

const sciGames = [
  { id: 'lever', emoji: '⚖️', color: 'teal', title: 'Balance the Lever', desc: 'Place weights and find the balance point — feel torque before you learn the formula.', diff: 'easy' },
  { id: 'acid-base', emoji: '🧪', color: 'coral', title: 'Acid-Base Mixer', desc: "Mix acids and bases, watch the color change, and guess the pH before it's revealed.", diff: 'med' },
  { id: 'circuit', emoji: '🔌', color: 'blue', title: 'Build a Circuit', desc: 'Connect batteries, bulbs and switches — light it up without short-circuiting.', diff: 'med' },
  { id: 'volcano', emoji: '🌋', color: 'yellow', title: 'Volcano Lab', desc: 'Trigger a chemical reaction and watch pressure build until eruption.', diff: 'easy' },
  { id: 'heat', emoji: '🌡️', color: 'purple', title: 'Heat Transfer Challenge', desc: 'Arrange materials by conductivity and predict which object heats up fastest.', diff: 'hard' },
  { id: 'plant', emoji: '🌱', color: 'pink', title: 'Grow the Plant', desc: 'Give the right light, water and soil at the right time to grow a healthy plant.', diff: 'easy' },
  { id: 'cell', emoji: '🔬', color: 'teal', title: 'Cell Match-Up', desc: 'Match each organelle to its job before the timer runs out.', diff: 'hard' },
  { id: 'solar', emoji: '🪐', color: 'blue', title: 'Solar System Sort', desc: 'Drag the planets into the correct order from the sun, against the clock.', diff: 'med' },
];

const algoGames = [
  { id: 'sort-race', emoji: '🏁', color: 'purple', title: 'Sorting Race', desc: 'Pick a sorting algorithm, race it against the clock, and beat your best time.', diff: 'easy' },
  { id: 'maze', emoji: '🧭', color: 'pink', title: 'Maze Pathfinder', desc: 'Guide a bot through a maze using BFS/DFS — see the shortest path light up.', diff: 'hard' },
  { id: 'stack', emoji: '📚', color: 'teal', title: 'Stack Stacker', desc: 'Push and pop crates under a time limit — break the rules and watch it overflow.', diff: 'easy' },
  { id: 'bst', emoji: '🌳', color: 'blue', title: 'Binary Tree Builder', desc: 'Drag nodes into place to build a valid binary search tree before time runs out.', diff: 'med' },
  { id: 'hash', emoji: '🔑', color: 'yellow', title: 'Hash Table Hunt', desc: 'Store and find keys fast — spot collisions before they slow you down.', diff: 'med' },
  { id: 'recursion', emoji: '🧩', color: 'coral', title: 'Recursion Puzzle', desc: 'Break a big problem into smaller ones — stack your recursive calls correctly to win.', diff: 'hard' },
  { id: 'binsearch', emoji: '🔍', color: 'purple', title: 'Guess the Number (Binary Search)', desc: 'Find the hidden number in the fewest guesses by halving the range each time.', diff: 'easy' },
  { id: 'graph', emoji: '🕸️', color: 'pink', title: 'Graph Connect', desc: 'Connect all the nodes with the minimum total cost — build your own spanning tree.', diff: 'med' },
];

const diffLabel = { easy: 'Easy', med: 'Medium', hard: 'Hard' };
const gameComponents = {
  lever: LeverGame,
  circuit: CircuitGame,
  'sort-race': SortingRaceGame,
  binsearch: BinarySearchGame,
};
function GameSection({ title, icon, sub, games, accent, onPlay }) {
  const [filter, setFilter] = useState('all');
  const visible = filter === 'all' ? games : games.filter((g) => g.diff === filter);

  return (
    <>
      <div className={`pz-section-head pz-${accent}`}>
        <div className="pz-ico">{icon}</div>
        <h2>{title}</h2>
        <span>{sub}</span>
        <div className="pz-filters">
          {['all', 'easy', 'med', 'hard'].map((d) => (
            <button
              key={d}
              className={`pz-filter-pill ${filter === d ? 'on' : ''}`}
              onClick={() => setFilter(d)}
              type="button"
            >
              {d === 'all' ? 'All' : diffLabel[d]}
            </button>
          ))}
        </div>
      </div>
      <div className="pz-grid">
        {visible.map((g) => {
          const playable = !!gameComponents[g.id];
          return (
            <div
              className={`pz-card pz-col-${g.color} ${playable ? '' : 'pz-card-soon'}`}
              key={g.id}
              onClick={() => playable && onPlay(g)}
            >
              <div className="pz-corner-sticker">{g.emoji}</div>
              <div className="pz-card-emoji">{g.emoji}</div>
              <h3 className="pz-game-title">{g.title}</h3>
              <p>{g.desc}</p>
              <div className="pz-card-foot">
                <span className={`pz-badge pz-${g.diff}`}>{diffLabel[g.diff]}</span>
                {playable ? (
                  <div className="pz-play-chip">
                    <svg viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z" /></svg>
                  </div>
                ) : (
                  <span className="pz-soon-tag">Soon</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}


function PlayZone() {
  const [activeGame, setActiveGame] = useState(null);

  const ActiveComponent = activeGame ? gameComponents[activeGame.id] : null;

  return (
    <div className="pz-page">
      <div className="pz-hero">
        <div className="pz-floaters">
          <div className="pz-floater pz-f1">🧪</div>
          <div className="pz-floater pz-f2">🧲</div>
          <div className="pz-floater pz-f3">⚡</div>
          <div className="pz-floater pz-f4">🌳</div>
        </div>
        <div className="pz-tag">🎉 WELCOME TO</div>
        <h1>Play Zone<br /><span>learning disguised as play.</span></h1>
        <p>Science experiments and algorithm challenges, turned into games you'll actually want to replay.</p>
        <div className="pz-xp-row">
          <div className="pz-xp-chip">⭐ 0 games played</div>
          <div className="pz-xp-chip">🏆 Best streak: 0</div>
        </div>
      </div>

      <GameSection
        title="Science Games"
        icon="🧪"
        sub="experiment · predict · discover"
        games={sciGames}
        accent="sci"
        onPlay={setActiveGame}
      />

      <GameSection
        title="Algorithm Games"
        icon="🧠"
        sub="race · sort · solve"
        games={algoGames}
        accent="algo"
        onPlay={setActiveGame}
      />

      {ActiveComponent && (
        <GameModal title={activeGame.title} emoji={activeGame.emoji} onClose={() => setActiveGame(null)}>
          <ActiveComponent />
        </GameModal>
      )}
    </div>
  );
}
export default PlayZone;