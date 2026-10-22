import { useState } from 'react';

function generateRandomArray(size = 10) {
  return Array.from({ length: size }, () => Math.floor(Math.random() * 90) + 10);
}

function generateSortedArray(size = 10) {
  return generateRandomArray(size).sort((a, b) => a - b);
}

function AlgoVisualizer() {
  const [algorithm, setAlgorithm] = useState('bubble');
  const [array, setArray] = useState(generateRandomArray());
  const [comparing, setComparing] = useState([]);
  const [found, setFound] = useState(null);
  const [sorting, setSorting] = useState(false);

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const bubbleSort = async () => {
    setSorting(true);
    let arr = [...array];

    for (let i = 0; i < arr.length; i++) {
      for (let j = 0; j < arr.length - i - 1; j++) {
        setComparing([j, j + 1]);
        await sleep(300);

        if (arr[j] > arr[j + 1]) {
          [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
          setArray([...arr]);
          await sleep(300);
        }
      }
    }

    setComparing([]);
    setSorting(false);
  };

  const binarySearch = async () => {
    setSorting(true);
    setFound(null);
    const arr = [...array];
    const target = arr[Math.floor(Math.random() * arr.length)];

    let low = 0;
    let high = arr.length - 1;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      setComparing([mid]);
      await sleep(600);

      if (arr[mid] === target) {
        setFound(mid);
        break;
      } else if (arr[mid] < target) {
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    setComparing([]);
    setSorting(false);
  };

  const handleRun = () => {
    if (algorithm === 'bubble') bubbleSort();
    else binarySearch();
  };

  const handleReset = () => {
    setFound(null);
    setComparing([]);
    if (algorithm === 'bubble') {
      setArray(generateRandomArray());
    } else {
      setArray(generateSortedArray()); // binary search needs a sorted array
    }
  };

  const handleAlgorithmChange = (e) => {
    const newAlgo = e.target.value;
    setAlgorithm(newAlgo);
    setFound(null);
    setComparing([]);
    setArray(newAlgo === 'bubble' ? generateRandomArray() : generateSortedArray());
  };

  return (
    <div style={{ maxWidth: '700px', margin: '60px auto', fontFamily: 'sans-serif', textAlign: 'center' }}>
      <h2>Algorithm Visualizer</h2>

      <select value={algorithm} onChange={handleAlgorithmChange} disabled={sorting} style={{ padding: '8px', marginBottom: '20px' }}>
        <option value="bubble">Bubble Sort</option>
        <option value="binary">Binary Search</option>
      </select>

      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', height: '200px', gap: '4px', marginBottom: '20px' }}>
        {array.map((value, idx) => (
          <div key={idx} style={{ textAlign: 'center' }}>
            <div
              style={{
                width: '30px',
                height: `${value * 2}px`,
                backgroundColor: found === idx ? '#2ecc71' : comparing.includes(idx) ? '#e74c3c' : '#3498db',
                transition: 'height 0.2s, background-color 0.2s',
              }}
            />
            <small>{value}</small>
          </div>
        ))}
      </div>

      {found !== null && <p style={{ color: '#2ecc71', fontWeight: 'bold' }}>Found at index {found}!</p>}

      <button onClick={handleRun} disabled={sorting} style={{ padding: '10px 20px', marginRight: '10px' }}>
        {sorting ? 'Running...' : algorithm === 'bubble' ? 'Start Sorting' : 'Start Search'}
      </button>
      <button onClick={handleReset} disabled={sorting} style={{ padding: '10px 20px' }}>
        Reset (New Array)
      </button>
    </div>
  );
}

export default AlgoVisualizer;