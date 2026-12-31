import { useEffect, useRef, useState } from 'react';
import { Scene } from './scene.jsx';

const STYLES = [['low', 'Cozy low-poly'], ['voxel', 'Voxel'], ['toon', 'Stylized toon']];
const STATES = [['work', 'Working'], ['coffee', 'Coffee trip'], ['needs', 'Needs you'], ['failed', 'Failed'], ['out', 'Out until reset']];
const EXPRESSIONS = [['body', 'Body only'], ['face', 'Body + face'], ['bubble', 'Body + face + bubble']];
const ASSETS = [['code', 'All made in code'], ['mix', 'Mix'], ['ready', 'All ready-made']];
const TIMES = [['day', 'Day'], ['evening', 'Evening']];
const SIZES = [['one', 'One room'], ['crowd', 'Stress test: 8 rooms']];

function Choice({ label, options, value, onChange, disabled }) {
  return (
    <fieldset disabled={disabled}>
      <legend>{label}</legend>
      <div className="options">
        {options.map(([id, name]) => (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{name}</button>
        ))}
      </div>
    </fieldset>
  );
}

// Any starting view can be opened directly, e.g. office-look.html#style=toon&state=failed
// skip=3 starts three seconds into the movement.
const start = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));

export function App() {
  const [style, setStyle] = useState(start.style ?? 'low');
  const [state, setState] = useState(start.state ?? 'work');
  const [expression, setExpression] = useState(start.expression ?? 'bubble');
  const [assets, setAssets] = useState(start.assets ?? 'code');
  const [time, setTime] = useState(start.time ?? 'day');
  const [size, setSize] = useState(start.size ?? 'one');
  const [stats, setStats] = useState(null);
  const [visible, setVisible] = useState(true);
  const stage = useRef();

  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    seen.observe(stage.current);
    return () => seen.disconnect();
  }, []);

  const low = style === 'low';
  const look = {
    style, expression, skip: Number(start.skip ?? 0), evening: time === 'evening',
    ready: low && assets !== 'code', readyCharacter: low && assets === 'ready',
  };

  return (
    <>
      <div ref={stage} className={`stage ${style} ${time}`}>
        <Scene look={look} activity={state} onBreakDone={() => setState('work')} crowd={size === 'crowd'} running={visible} onSample={setStats} />
        <output>{stats ? `${stats.fps} fps · ${stats.calls} draw calls · ${Math.round(stats.triangles / 1000)}k triangles` : 'Measuring…'}</output>
      </div>
      <div className="controls">
        <Choice label="Style" options={STYLES} value={style} onChange={setStyle} />
        <Choice label="What the employee is doing" options={STATES} value={state} onChange={setState} disabled={size === 'crowd'} />
        <Choice label="How expressive" options={EXPRESSIONS} value={expression} onChange={setExpression} />
        <Choice label="Models (low-poly only)" options={ASSETS} value={assets} onChange={setAssets} disabled={!low} />
        <Choice label="Light" options={TIMES} value={time} onChange={setTime} />
        <Choice label="Performance" options={SIZES} value={size} onChange={setSize} />
      </div>
    </>
  );
}
