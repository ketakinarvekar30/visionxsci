import { useState } from 'react';

const MIN = 1;
const MAX = 100;

function optimalGuesses(lo, hi) {
  return Math.ceil(Math.log2(hi - lo + 1));
}

function BinarySearchGame() {
  const [secret, setSecret] = useState(() => MIN + Math.floor(Math.random() * (MAX - MIN + 1)));
  const [lo, setLo] = useState(MIN);
  const [hi, setHi] = useState(MAX);
  const [guess, setGuess] = useState('');
  const [history, setHistory] = useState([]);
  const [won, setWon] = useState(false);

  const optimal = optimalGuesses(MIN, MAX);

  const submit = (e) => {
    e.preventDefault();
    if (won) return;
    const g = Number(guess);
    if (!Number.isInteger(g) || g < lo || g > hi) return;
    if (g === secret) {
      setHistory((h) => [...h, { g, result: 'correct' }]);
      setWon(true);
    } else if (g < secret) {
      setLo(g + 1);
      setHistory((h) => [...h, { g, result: 'higher' }]);
    } else {
      setHi(g - 1);
      setHistory((h) => [...h, { g, result: 'lower' }]);
    }
    setGuess('');
  };

  const playAgain = () => {
    setSecret(MIN + Math.floor(Math.random() * (MAX - MIN + 1)));
    setLo(MIN);
    setHi(MAX);
    setGuess('');
    setHistory([]);
    setWon(false);
  };

  const loPct = ((lo - MIN) / (MAX - MIN)) * 100;
  const hiPct = ((hi - MIN) / (MAX - MIN)) * 100;

  return (
    <div className="pzg-bsearch">
      <p className="pzg-lever-goal">
        I'm thinking of a number between {MIN} and {MAX}. Guess it in as few tries as possible — after each guess
        I'll tell you higher or lower. Cut the range in half each time to guess optimally.
      </p>

      <div className="pzg-bsearch-range">
        <span>{lo}</span>
        <div className="pzg-bsearch-track">
          <div className="pzg-bsearch-fill" style={{ left: `${loPct}%`, width: `${Math.max(0, hiPct - loPct)}%` }} />
        </div>
        <span>{hi}</span>
      </div>

      {!won ? (
        <form className="pzg-bsearch-form" onSubmit={submit}>
          <input
            type="number"
            min={lo}
            max={hi}
            value={guess}
            onChange={(e) => setGuess(e.target.value)}
            placeholder={`${lo} – ${hi}`}
            className="pzg-bsearch-input"
          />
          <button className="pzg-btn-primary" type="submit">Guess</button>
        </form>
      ) : (
        <div className="pzg-lever-msg">
          🎉 Found it — <b>{secret}</b> — in {history.length} guess{history.length === 1 ? '' : 'es'}.{' '}
          {history.length <= optimal ? "That's optimal!" : `Optimal was ${optimal}.`}
        </div>
      )}

      <div className="pzg-bsearch-history">
        {history.map((h, i) => (
          <span key={i} className={`pzg-bsearch-chip ${h.result}`}>
            {h.g} {h.result === 'higher' ? '↑' : h.result === 'lower' ? '↓' : '✓'}
          </span>
        ))}
      </div>

      <div className="pzg-lever-actions">
        <button className="pzg-btn-primary" onClick={playAgain}>
          {won ? 'Play again' : 'Restart'}
        </button>
      </div>
    </div>
  );
}

export default BinarySearchGame;