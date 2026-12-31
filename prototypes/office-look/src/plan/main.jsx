import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { projectName } from './people.js';
import { Simulation } from './simulation.js';
import { OfficeView } from './view.jsx';

const VIEWS = [['all', 'Whole office'], ['projects', 'Projects'], ['boss', 'Your office'], ['kitchen', 'Kitchen'], ['play', 'Play space'], ['rest', 'Rest space']];
const ACTIVITIES = [['work', 'Working'], ['needs', 'Needs you'], ['failed', 'Failed'], ['out', 'Out until reset'], ['idle', 'No work'], ['coffee', 'Coffee']];
const TIMES = [[false, 'Day'], [true, 'Evening']];
const MOST_PROJECTS = 7;

// A starting point can be opened directly, for example
// office-plan.html#projects=3&view=boss&do=needs,needs,work&skip=20&run=0
const start = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));

function startSimulation() {
  const sim = new Simulation(Number(start.projects ?? 1));
  start.do?.split(',').forEach((activity, i) => sim.employees[i] && sim.setActivity(sim.employees[i].id, activity));
  sim.running = start.run !== '0';
  for (let i = 0; i < Number(start.skip ?? 0) * 30; i++) sim.step(1 / 30);
  return sim;
}

function Choice({ label, options, value, onChange }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="options">
        {options.map(([id, name]) => <button key={name} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{name}</button>)}
      </div>
    </fieldset>
  );
}

function App() {
  const sim = useMemo(startSimulation, []);
  const [, refresh] = useReducer((n) => n + 1, 0);
  const [view, setView] = useState(start.view ?? 'all');
  const [evening, setEvening] = useState(start.time === 'evening');
  const [selected, setSelected] = useState(sim.employees[1].id);
  const [stats, setStats] = useState(null);
  const [visible, setVisible] = useState(true);
  const stage = useRef();

  useEffect(() => {
    sim.listeners.add(refresh);
    const seen = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    seen.observe(stage.current);
    return () => { sim.listeners.delete(refresh); seen.disconnect(); };
  }, [sim]);

  const projects = sim.office.projectCount;
  const person = sim.employees.find((e) => e.id === selected) ?? sim.employees[0];
  const setRunning = (on) => { sim.running = on; refresh(); };

  return (
    <>
      <div ref={stage} className={`stage plan low ${evening ? 'evening' : 'day'}`}>
        <OfficeView sim={sim} view={view} evening={evening} selected={person.id} onSelect={setSelected} running={visible} onSample={setStats} />
        <output>{stats ? `${stats.fps} fps · ${stats.calls} draw calls · ${Math.round(stats.triangles / 1000)}k triangles` : 'Measuring…'}</output>
      </div>
      <div className="controls">
        <Choice label="Look at" options={VIEWS} value={view} onChange={setView} />
        <fieldset>
          <legend>Employee (or click one in the office)</legend>
          <select aria-label="Employee" value={person.id} onChange={(event) => setSelected(event.target.value)}>
            {sim.employees.map((e) => <option key={e.id} value={e.id}>{projectName(e.project)}: {e.role}</option>)}
          </select>
        </fieldset>
        <Choice label="What they are doing" options={ACTIVITIES} value={person.activity} onChange={(activity) => { setRunning(false); sim.setActivity(person.id, activity); }} />
        <fieldset>
          <legend>Your office</legend>
          <div className="options">
            <button type="button" disabled={!sim.queue.length} onClick={() => sim.answer()}>Answer the first in line ({sim.queue.length} waiting)</button>
          </div>
        </fieldset>
        <fieldset>
          <legend>Projects: {projects}</legend>
          <div className="options">
            <button type="button" disabled={projects === MOST_PROJECTS} onClick={() => sim.setProjects(projects + 1)}>Add project</button>
            <button type="button" disabled={projects === 1} onClick={() => sim.setProjects(projects - 1)}>Remove project</button>
          </div>
        </fieldset>
        <Choice label="Made-up working day" options={[[true, 'Running'], [false, 'Paused']]} value={sim.running} onChange={setRunning} />
        <Choice label="Light" options={TIMES} value={evening} onChange={setEvening} />
      </div>
    </>
  );
}

createRoot(document.getElementById('app')).render(<App />);
