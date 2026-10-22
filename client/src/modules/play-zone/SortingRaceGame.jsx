import { useState, useRef, useEffect, useCallback } from 'react';

const SIZE = 16;
const ALGOS = [
  { id: 'bubble', label: 'Bubble Sort' },
  { id: 'selection', label: 'Selection Sort' },
  { id: 'insertion', label: 'Insertion Sort' },
];

function randomArray() {
  return Array.from({ length: SIZE }, () => 8 + Math.floor(Math.random() * 92));
}

function* bubbleSteps(a) {
  const arr = [...a];
  for (let i = 0; i < arr.length - 1; i++) {
    for (let j = 0; j < arr.length - 1 - i; j++) {
      yield { compare: [j, j + 1], arr: [...arr] };
      if (arr[j] > arr[j + 1]) {
        [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
        yield { swap: [j, j + 1], arr: [...arr] };
      }
    }
  }
  yield { done: true, arr: [...arr] };
}

function* selectionSteps(a) {
  const arr = [...a];
  for (let i = 0; i < arr.length - 1; i++) {
    let min = i;
    for (let j = i + 1; j < arr.length; j++) {
      yield { compare: [min, j], arr: [...arr] };
      if (arr[j] < arr[min]) min = j;
    }
    if (min !== i) {
      [arr[i], arr[min]] = [arr[min], arr[i]];
      yield { swap: [i, min], arr: [...arr] };
    }
  }
  yield { done: true, arr: [...arr] };
}

function* insertionSteps(a) {
  const arr = [...a];
  for (let i = 1; i < arr.length; i++) {
    let j = i;
    while (j > 0) {
      yield { compare: [j - 1, j], arr: [...arr] };
      if (arr[j - 1] <= arr[j]) break;
      [arr[j - 1], arr[j]] = [arr[j], arr[j - 1]];
      yield { swap: [j - 1, j], arr: [...arr] };
      j -= 1;
    }
  }
  yield { done: true, arr: [...arr] };
}

const GENERATORS = { bubble: bubbleSteps, selection: selectionSteps, insertion: insertionSteps };

function SortingRaceGame() {
  const [algo, setAlgo] = useState('bubble');
  const [base, setBase] = useState(randomArray);
  const [bars, setBars] = useState(base);
  const [active, setActive] = useState([]);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem(`pzg-sort-best-${algo}`)) || null);
  const genRef = useRef(null);
  const timerRef = useRef(null);
  const startRef = useRef(0);

  useEffect(() => {
    setBest(Number(localStorage.getItem(`pzg-sort-best-${algo}`)) || null);
  }, [algo]);

  const stop = useCallback(() => {
    clearInterval(timerRef.current);
    setRunning(false);
  }, []);

  useEffect(() => () => clearInterval(timerRef.current), []);

  const shuffle = () => {
    stop();
    const arr = randomArray();
    setBase(arr);
    setBars(arr);
    setActive([]);
    setDone(false);
    setElapsed(0);
  };

  const start = () => {
    if (running) return;
    setBars(base);
    setDone(false);
    setActive([]);
    genRef.current = GENERATORS[algo](base);
    startRef.current = performance.now();
    setRunning(true);
    timerRef.current = setInterval(() => {
      const step = genRef.current.next();
      setElapsed(performance.now() - startRef.current);
      if (step.done) {
        clearInterval(timerRef.current);
        setRunning(false);
        return;
      }
      const { value } = step;
      if (value.done) {
        setBars(value.arr);
        setActive([]);
        setDone(true);
        clearInterval(timerRef.current);
        setRunning(false);
        const ms = performance.now() - startRef.current;
        setElapsed(ms);
        const key = `pzg-sort-best-${algo}`;
        const prevBest = Number(localStorage.getItem(key)) || null;
        if (!prevBest || ms < prevBest) {
          localStorage.setItem(key, String(ms));
          setBest(ms);
        }
        return;
      }
      setBars(value.arr);
      setActive(value.compare || value.swap || []);
    }, 55);
  };

  return (
    <div className="pzg-sort">
      <div className="pzg-sort-controls">
        {ALGOS.map((a) => (
          <button
            key={a.id}
            type="button"
            className={`pzg-weight-pick ${algo === a.id ? 'on' : ''}`}
            onClick={() => !running && setAlgo(a.id)}
            disabled={running}
          >
            {a.label}
          </button>
        ))}
      </div>

      <div className="pzg-sort-bars">
        {bars.map((v, i) => (
          <div
            key={i}
            className={`pzg-sort-bar ${active.includes(i) ? 'active' : ''} ${done ? 'sorted' : ''}`}
            style={{ height: `${v}%` }}
          />
        ))}
      </div>

      <div className="pzg-lever-stats">
        <span>⏱ {(elapsed / 1000).toFixed(2)}s</span>
        <span>🏆 Best: {best ? `${(best / 1000).toFixed(2)}s` : '—'}</span>
      </div>

      <div className="pzg-lever-actions">
        <button className="pzg-btn-ghost" onClick={shuffle} disabled={running}>Shuffle</button>
        <button className="pzg-btn-primary" onClick={start} disabled={running}>
          {running ? 'Sorting…' : done ? 'Race again' : 'Start race'}
        </button>
      </div>
    </div>
  );
}

export default SortingRaceGame;