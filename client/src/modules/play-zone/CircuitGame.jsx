import { useState, useMemo } from 'react';

const COLS = 6;
const ROWS = 3;
const BATTERY = { r: 1, c: 0 };
const BULB = { r: 1, c: COLS - 1 };

function makeBlocked(level) {
  const blocked = new Set();
  const count = Math.min(4, level);
  let tries = 0;
  while (blocked.size < count && tries < 50) {
    tries += 1;
    const r = Math.floor(Math.random() * ROWS);
    const c = 1 + Math.floor(Math.random() * (COLS - 2));
    if ((r === BATTERY.r && c === BATTERY.c) || (r === BULB.r && c === BULB.c)) continue;
    blocked.add(`${r},${c}`);
  }
  return blocked;
}

function isConnected(wires, blocked) {
  const start = `${BATTERY.r},${BATTERY.c}`;
  const goal = `${BULB.r},${BULB.c}`;
  const visited = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift();
    if (cur === goal) return true;
    const [r, c] = cur.split(',').map(Number);
    [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(([nr, nc]) => {
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) return;
      const key = `${nr},${nc}`;
      if (visited.has(key) || blocked.has(key)) return;
      const isTerminal = key === start || key === goal;
      if (!wires.has(key) && !isTerminal) return;
      visited.add(key);
      queue.push(key);
    });
  }
  return false;
}

function CircuitGame() {
  const [level, setLevel] = useState(1);
  const [blocked] = useMemo(() => [makeBlocked(level)], [level]);
  const [wires, setWires] = useState(new Set());
  const [won, setWon] = useState(false);

  const toggle = (r, c) => {
    if (won) return;
    if ((r === BATTERY.r && c === BATTERY.c) || (r === BULB.r && c === BULB.c)) return;
    const key = `${r},${c}`;
    if (blocked.has(key)) return;
    setWires((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      const connected = isConnected(next, blocked);
      if (connected) setWon(true);
      return next;
    });
  };

  const nextLevel = () => {
    setLevel((l) => l + 1);
    setWires(new Set());
    setWon(false);
  };

  const reset = () => {
    setWires(new Set());
    setWon(false);
  };

  const cells = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const key = `${r},${c}`;
      const isBattery = r === BATTERY.r && c === BATTERY.c;
      const isBulb = r === BULB.r && c === BULB.c;
      const isBlocked = blocked.has(key);
      const isWire = wires.has(key);
      cells.push(
        <button
          key={key}
          type="button"
          className={[
            'pzg-circuit-cell',
            isBattery && 'battery',
            isBulb && won && 'bulb on',
            isBulb && !won && 'bulb',
            isBlocked && 'blocked',
            isWire && 'wire',
          ].filter(Boolean).join(' ')}
          onClick={() => toggle(r, c)}
          disabled={isBattery || isBulb || isBlocked}
        >
          {isBattery && '🔋'}
          {isBulb && (won ? '💡' : '⚪')}
          {isBlocked && '✕'}
        </button>
      );
    }
  }

  return (
    <div className="pzg-circuit">
      <div className="pzg-lever-stats">
        <span>Level {level}</span>
        <span>{won ? 'Circuit complete!' : 'Tap cells to lay wire'}</span>
      </div>
      <p className="pzg-lever-goal">
        Connect the battery to the bulb with a continuous path of wire. Tap empty cells to add or remove wire —
        blocked cells (✕) can't be used.
      </p>
      <div className="pzg-circuit-grid" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}>
        {cells}
      </div>
      <div className="pzg-lever-actions">
        {!won ? (
          <button className="pzg-btn-ghost" onClick={reset}>Clear wires</button>
        ) : (
          <button className="pzg-btn-primary" onClick={nextLevel}>Next level →</button>
        )}
      </div>
    </div>
  );
}

export default CircuitGame;