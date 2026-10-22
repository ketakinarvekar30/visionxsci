import { useState, useMemo } from 'react';

const SLOTS = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5];
const WEIGHTS = [1, 2, 3, 4, 5];

function makePuzzle() {
  const lockDist = SLOTS[Math.floor(Math.random() * 5)]; // one of the left slots (-5..-1)
  const lockWeight = WEIGHTS[Math.floor(Math.random() * WEIGHTS.length)];
  return { lockDist, lockWeight, target: Math.abs(lockDist) * lockWeight };
}

function LeverGame() {
  const [round, setRound] = useState(1);
  const [streak, setStreak] = useState(0);
  const [puzzle, setPuzzle] = useState(makePuzzle);
  const [placed, setPlaced] = useState({}); // slotDist -> weight (right side only, positive slots)
  const [selectedWeight, setSelectedWeight] = useState(WEIGHTS[0]);
  const [won, setWon] = useState(false);
  const [message, setMessage] = useState('Pick a weight, then tap a slot on the right side.');

  const rightTorque = useMemo(
    () => Object.entries(placed).reduce((sum, [dist, w]) => sum + Number(dist) * w, 0),
    [placed]
  );
  const leftTorque = Math.abs(puzzle.lockDist) * puzzle.lockWeight;
  const net = rightTorque - leftTorque; // positive = right heavier
  const angle = Math.max(-18, Math.min(18, net * 2.2));

  const placeOn = (dist) => {
    if (won) return;
    setPlaced((prev) => {
      const next = { ...prev };
      if (next[dist] === selectedWeight) delete next[dist];
      else next[dist] = selectedWeight;
      return next;
    });
  };

  const check = () => {
    if (rightTorque === leftTorque && Object.keys(placed).length > 0) {
      setWon(true);
      setStreak((s) => s + 1);
      setMessage(`Balanced! Torque on both sides = ${leftTorque}. Nice work.`);
    } else {
      setStreak(0);
      setMessage(`Not balanced yet — left side pulls with torque ${leftTorque}, right side is at ${rightTorque}.`);
    }
  };

  const next = () => {
    setPuzzle(makePuzzle());
    setPlaced({});
    setWon(false);
    setMessage('Pick a weight, then tap a slot on the right side.');
    setRound((r) => r + 1);
  };

  return (
    <div className="pzg-lever">
      <div className="pzg-lever-stats">
        <span>Round {round}</span>
        <span>🔥 Streak {streak}</span>
      </div>

      <p className="pzg-lever-goal">
        A <b>{puzzle.lockWeight} kg</b> weight is locked <b>{Math.abs(puzzle.lockDist)}</b> slots from the center.
        Balance the lever by placing weight on the right side — torque = weight × distance.
      </p>

      <div className="pzg-lever-rig">
        <div className="pzg-lever-pivot" />
        <div className="pzg-lever-plank" style={{ transform: `rotate(${angle}deg)` }}>
          {SLOTS.map((d) => (
            <button
              key={d}
              type="button"
              className={`pzg-lever-slot ${d < 0 ? 'locked' : ''} ${placed[d] ? 'filled' : ''}`}
              style={{ left: `${50 + d * 8.5}%` }}
              onClick={() => d > 0 && placeOn(d)}
              disabled={d < 0}
            >
              {d < 0 && Math.abs(d) === Math.abs(puzzle.lockDist) ? (
                <span className="pzg-lever-weight locked">{puzzle.lockWeight}kg</span>
              ) : placed[d] ? (
                <span className="pzg-lever-weight">{placed[d]}kg</span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      <div className="pzg-lever-tray">
        <span className="pzg-lever-tray-label">Weight to place:</span>
        {WEIGHTS.map((w) => (
          <button
            key={w}
            type="button"
            className={`pzg-weight-pick ${selectedWeight === w ? 'on' : ''}`}
            onClick={() => setSelectedWeight(w)}
          >
            {w}kg
          </button>
        ))}
      </div>

      <p className="pzg-lever-msg">{message}</p>

      <div className="pzg-lever-actions">
        {!won ? (
          <button className="pzg-btn-primary" onClick={check}>Check balance</button>
        ) : (
          <button className="pzg-btn-primary" onClick={next}>Next round →</button>
        )}
      </div>
    </div>
  );
}

export default LeverGame;