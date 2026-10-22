import { useState } from 'react';

const MAX_SIZE = 5;

function DSVisualizer() {
  const [stack, setStack] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [message, setMessage] = useState('');

  const handlePush = () => {
    if (inputValue.trim() === '') return;

    if (stack.length >= MAX_SIZE) {
      setMessage('Stack Overflow! Cannot push, stack is full');
      return;
    }

    setStack([...stack, inputValue]);
    setMessage(`Pushed ${inputValue}`);
    setInputValue('');
  };

  const handlePop = () => {
    if (stack.length === 0) {
      setMessage('Stack Underflow! Cannot pop, stack is empty');
      return;
    }
    const popped = stack[stack.length - 1];
    setStack(stack.slice(0, -1));
    setMessage(`Popped ${popped}`);
  };

  return (
    <div style={{ maxWidth: '500px', margin: '60px auto', fontFamily: 'sans-serif', textAlign: 'center' }}>
      <h2>Stack Visualizer</h2>
      <p style={{ color: '#555' }}>LIFO — Last In, First Out (Max size: {MAX_SIZE})</p>

      <div style={{ marginBottom: '15px' }}>
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder="Enter a value"
          style={{ padding: '8px', marginRight: '10px' }}
        />
        <button onClick={handlePush} style={{ padding: '8px 16px', marginRight: '10px' }}>
          Push
        </button>
        <button onClick={handlePop} style={{ padding: '8px 16px' }}>
          Pop
        </button>
      </div>

      <p style={{ color: '#555' }}>
        Size: {stack.length} / {MAX_SIZE}
      </p>

      {message && (
        <p style={{ color: message.includes('Overflow') || message.includes('Underflow') ? '#e74c3c' : '#2980b9' }}>
          {message}
        </p>
      )}

      <div
        style={{
          display: 'flex',
          flexDirection: 'column-reverse',
          alignItems: 'center',
          gap: '6px',
          minHeight: '250px',
          border: '2px dashed #ccc',
          padding: '10px',
        }}
      >
        {stack.length === 0 && <p style={{ color: '#aaa' }}>Stack is empty</p>}
        {stack.map((value, idx) => (
          <div
            key={idx}
            style={{
              width: '150px',
              padding: '10px',
              backgroundColor: idx === stack.length - 1 ? '#e74c3c' : '#3498db',
              color: 'white',
              borderRadius: '4px',
            }}
          >
            {value} {idx === stack.length - 1 && '← top'}
          </div>
        ))}
      </div>
    </div>
  );
}

export default DSVisualizer;