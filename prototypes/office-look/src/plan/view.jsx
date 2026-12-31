import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bubbleTexture, CodedCharacter, Glow, Item, Look } from '../parts.jsx';
import { PALETTES } from '../specs.js';
import { BOSS_LOOK, projectName } from './people.js';
import { updatePerson } from './poses.js';

const PALETTE = { ...PALETTES.low, tile: '#d8c4a4', felt: '#3f8a62', night: '#5c5f8f', cushion: '#6593aa', cardboard: '#c79a66', blanket: '#7f86bd' };
const SCREEN = { work: '#a9e0ff', failed: '#ff5a4d', off: '#2c3140' };
const LOOK = { style: 'low', expression: 'bubble' };

function useMerged(points, shape) {
  return useMemo(() => (points.length ? mergeGeometries(points.map(([x, y, z]) => shape().translate(x, y, z))) : null), [points]);
}

function GlowAt({ points, shape, color, strength }) {
  const geometry = useMerged(points, shape);
  return geometry && <Glow geometry={geometry} color={color} strength={strength} />;
}

const bulb = () => new THREE.SphereGeometry(0.03, 8, 6);
const shade = () => new THREE.CylinderGeometry(0.07, 0.12, 0.16, 8);
const night = () => new THREE.CylinderGeometry(0.06, 0.09, 0.13, 8);
const pane = () => new THREE.PlaneGeometry(1.3, 0.85);
const sidePane = () => pane().rotateY(Math.PI / 2);

const glass = new THREE.MeshStandardMaterial({ color: '#d3ecf0', transparent: true, opacity: 0.2, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide });

function floorText(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const g = canvas.getContext('2d');
  g.font = '700 58px system-ui, sans-serif';
  g.fillStyle = '#fff3dc';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 50);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function Sign({ sign }) {
  const text = sign.free ? 'Next project' : projectName(sign.project);
  const texture = useMemo(() => floorText(text), [text]);
  return (
    <mesh position={[sign.at[0], 0.012, sign.at[1]]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[2.1, 0.39]} />
      <meshBasicMaterial map={texture} transparent opacity={sign.free ? 0.6 : 0.95} depthWrite={false} />
    </mesh>
  );
}

function Building({ office, evening }) {
  const bulbs = useMemo(() => {
    const n = Math.round(office.width / 0.4);
    return Array.from({ length: n }, (_, i) => [0.2 + (i * (office.width - 0.4)) / (n - 1), 1.8 - Math.sin(((i % 5) / 5) * Math.PI) * 0.1, 0.06]);
  }, [office]);
  const backPanes = useMemo(() => office.windows.back.map((x) => [x, 1.2, -0.09]), [office]);
  const leftPanes = useMemo(() => office.windows.left.map((z) => [-0.09, 1.2, z]), [office]);
  const sky = evening ? '#3a4a80' : '#d5efff';
  const lamp = evening ? '#ffd58a' : '#ffe6b5';
  return (
    <>
      <Item id={`office${office.projectCount}`} prims={office.prims} palette={PALETTE} />
      <GlowAt points={backPanes} shape={pane} color={sky} />
      <GlowAt points={leftPanes} shape={sidePane} color={sky} />
      <GlowAt points={bulbs} shape={bulb} color={evening ? '#ffcf7a' : '#fff0c9'} />
      <GlowAt points={office.lamps} shape={shade} color={lamp} />
      <GlowAt points={office.nightlights} shape={night} color={evening ? '#c9b8ff' : '#e6dcff'} />
      {office.glass.map((g, i) => (
        <mesh key={i} material={glass} position={[g.at[0], 0.8, g.at[1]]} rotation-y={g.turn} renderOrder={5}><planeGeometry args={[g.length - 0.1, 1.4]} /></mesh>
      ))}
      {office.signs.map((s) => <Sign key={`${s.project}${s.free}`} sign={s} />)}
    </>
  );
}

// Everything whose look follows from what people are doing.
function LiveThings({ sim }) {
  const { office } = sim;
  const screens = useRef([]);
  const blankets = useRef([]);
  const tv = useRef();
  const color = useMemo(() => new THREE.Color(), []);
  useFrame(({ clock }) => {
    const at = new Map(sim.employees.filter((e) => e.spot && e.settled > 0.9).map((e) => [e.spot.id, e]));
    screens.current.forEach((mesh, i) => {
      if (!mesh) return;
      const user = i === 0 ? { activity: 'work' } : at.get(`desk${i - 1}`);
      mesh.material.color.set(user ? SCREEN[user.activity] ?? SCREEN.off : SCREEN.off);
    });
    blankets.current.forEach((mesh, i) => { if (mesh) mesh.scale.y = at.has(`bed${i}`) ? 1 : 0.3; });
    const playing = ['couch0', 'couch1', 'couch2'].some((id) => at.has(id));
    const t = clock.elapsedTime;
    tv.current.material.color.copy(playing ? color.setHSL((Math.floor(t * 1.5) * 0.27) % 1, 0.7, 0.6 + Math.sin(t * 9) * 0.06) : color.set('#20232c'));
  });
  return (
    <>
      {office.screens.map(([x, y, z], i) => (
        <mesh key={i} ref={(m) => { screens.current[i] = m; }} position={[x - 0.029, y, z]} rotation-y={i === 0 ? -0.5 : -0.32}>
          <boxGeometry args={[0.006, 0.3, 0.54]} /><meshBasicMaterial toneMapped={false} />
        </mesh>
      ))}
      <mesh ref={tv} position={[office.tv[0] - 0.001, office.tv[1], office.tv[2]]}><boxGeometry args={[0.02, 0.58, 1.06]} /><meshBasicMaterial toneMapped={false} /></mesh>
      {office.spots.bed.map((bed, i) => (
        <group key={bed.id} ref={(g) => { blankets.current[i] = g; }} position={[bed.at[0], 0.36, bed.at[1] - 0.25]}>
          <Item id="blanket" palette={PALETTE} prims={[{ c: 'blanket', box: [0.82, 0.3, 0.82], at: [0, 0.15, 0], round: 0.06 }]} />
        </group>
      ))}
    </>
  );
}

let bubbles;
const getBubbles = () => (bubbles ??= {
  needs: bubbleTexture('?', '#4a3200', '#ffd257'),
  failed: bubbleTexture('!', '#ffffff', '#d8453a'),
  out: bubbleTexture('Zz  back 14:00', '#33405f', '#e8edf8'),
  outFar: bubbleTexture('Zz', '#33405f', '#e8edf8'),
});

const worldPosition = new THREE.Vector3();

// Bubbles keep a readable size however far away the camera is.
function Bubble({ e }) {
  const ref = useRef();
  useFrame(({ camera, clock, size }) => {
    const sprite = ref.current;
    const far = sprite.getWorldPosition(worldPosition).distanceTo(camera.position);
    const name = e.activity === 'out' && far > 14 ? 'outFar' : e.activity;
    const bubble = getBubbles()[name];
    sprite.visible = Boolean(bubble) && (e.activity !== 'out' || e.settled > 0.8);
    if (!bubble) return;
    if (sprite.material.map !== bubble.texture) { sprite.material.map = bubble.texture; sprite.material.needsUpdate = true; }
    const height = Math.max(0.28, (far * 12.5) / size.height);
    sprite.scale.set(height * bubble.aspect, height, 1);
    sprite.position.set(e.x, (e.lying ? 0.75 : e.seated ? 1.18 : 1.3) + height / 2 + Math.sin(clock.elapsedTime * 2.4) * 0.025, e.lying ? e.z - 1 : e.z);
  });
  return <sprite ref={ref} renderOrder={10}><spriteMaterial depthTest={false} toneMapped={false} transparent /></sprite>;
}

const cueGeometry = new THREE.CylinderGeometry(0.009, 0.016, 1.25, 6).rotateX(Math.PI / 2);

function Employee({ e, sim, selected, onSelect }) {
  const body = useRef();
  const cue = useRef();
  const ring = useRef();
  useFrame(({ clock }) => {
    body.current.position.set(e.x, 0.47 * (e.lying ?? 0), e.z);
    body.current.rotation.set((-Math.PI / 2) * (e.lying ?? 0), e.yaw, 0, 'YXZ');
    cue.current.visible = e.spot?.kind === 'pool';
    if (e.aiming) {
      cue.current.position.set(-0.13, 0.62, 0.42 + Math.sin(clock.elapsedTime * 3) * 0.05);
      cue.current.rotation.set(0.04, 0.12, 0);
    } else {
      cue.current.position.set(-0.2, 0.63, 0.25);
      cue.current.rotation.set(-Math.PI / 2, 0, 0);
    }
    ring.current.position.set(e.x, 0.04, e.z);
  });
  return (
    <>
      <group ref={body}>
        <CodedCharacter actor={e} person={e.look} />
        <mesh ref={cue} geometry={cueGeometry} castShadow><meshStandardMaterial color="#d9b27a" /></mesh>
        <mesh visible={false} position-y={0.7} onClick={(event) => { event.stopPropagation(); if (event.delta < 6) onSelect(e.id); }}>
          <cylinderGeometry args={[0.36, 0.36, 1.5, 8]} />
        </mesh>
      </group>
      <mesh ref={ring} rotation-x={-Math.PI / 2} visible={selected}>
        <ringGeometry args={[0.36, 0.43, 32]} /><meshBasicMaterial color="#fff6df" toneMapped={false} />
      </mesh>
      <Bubble e={e} />
    </>
  );
}

function Boss({ boss }) {
  return <group position={[boss.spot.at[0], 0, boss.spot.at[1]]} rotation-y={boss.spot.yaw}><CodedCharacter actor={boss} person={BOSS_LOOK} /></group>;
}

function Clockwork({ sim, boss }) {
  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    sim.step(dt);
    const talking = sim.atTheDesk();
    boss.spot = sim.office.spots.boss[0];
    updatePerson(boss, t, dt, Boolean(talking));
    sim.employees.forEach((e, i) => updatePerson(e, t + i * 1.7, dt, e === talking));
  }, -1);
  return null;
}

function Lights({ office, evening }) {
  const target = useMemo(() => new THREE.Object3D(), []);
  const [cx, cz] = [office.width / 2, office.depth / 2];
  const size = Math.hypot(office.width, office.depth) / 2 + 0.6;
  const warm = evening ? 5.5 : 0.8;
  return (
    <>
      <hemisphereLight args={[evening ? '#8f94c9' : '#fff0dc', evening ? '#6a4038' : '#a8714c', evening ? 0.95 : 1.2]} />
      <primitive object={target} position={[cx, 0, cz]} />
      <directionalLight key={size} target={target} color={evening ? '#93a4e6' : '#ffd9a6'} intensity={evening ? 0.95 : 2.7} position={[cx + 5.5, 11, cz + 7]} castShadow
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0005} shadow-normalBias={0.03} shadow-radius={3}
        shadow-camera-left={-size} shadow-camera-right={size} shadow-camera-top={size} shadow-camera-bottom={-size} shadow-camera-far={40} />
      {office.lights.map(([x, z], i) => (
        <pointLight key={i} color={i === 2 ? '#a99cff' : '#ffb062'} intensity={i === 2 ? warm * 0.6 : warm} distance={6} position={[x, 1.7, z]} />
      ))}
      <pointLight color="#ffb062" intensity={warm * 1.3} distance={8} position={[Math.min(office.width - 6, 4), 1.9, 6.6]} />
    </>
  );
}

const DIRECTION = new THREE.Vector3(4, 4.3, 6.7).normalize();

function Camera({ office, view }) {
  const { camera, gl, size } = useThree();
  const controls = useRef();
  const goal = useRef(null);
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    // Inside a page the wheel should scroll the page; opened on its own it can zoom.
    Object.assign(c, { enableDamping: true, enablePan: false, enableZoom: window.self === window.top, minDistance: 5, maxDistance: 60, maxPolarAngle: 1.4, minAzimuthAngle: -0.3, maxAzimuthAngle: 1.8 });
    c.addEventListener('start', () => { goal.current = null; });
    controls.current = c;
    return () => c.dispose();
  }, [camera, gl]);
  const first = useRef(true);
  useEffect(() => {
    const { at, size: extent } = office.views[view];
    const distance = extent / 2 / (Math.tan(THREE.MathUtils.degToRad(13.5)) * Math.min(size.width / size.height, 1.5));
    const target = new THREE.Vector3(at[0], 0.4, at[1]);
    goal.current = { target, position: target.clone().addScaledVector(DIRECTION, distance) };
    if (first.current) {
      controls.current.target.copy(target);
      camera.position.copy(goal.current.position);
      first.current = false;
    }
  }, [office, view, size.width, size.height, camera]);
  useFrame((_, dt) => {
    if (goal.current) {
      const k = 1 - Math.exp(-4 * Math.min(dt, 0.05));
      controls.current.target.lerp(goal.current.target, k);
      camera.position.lerp(goal.current.position, k);
      if (camera.position.distanceTo(goal.current.position) < 0.01) goal.current = null;
    }
    controls.current.update();
  });
  return null;
}

function Meter({ onSample }) {
  const m = useRef({ frames: 0, since: performance.now() });
  useFrame(({ gl }) => {
    const now = performance.now();
    m.current.frames++;
    if (now - m.current.since < 1000) return;
    onSample({ fps: Math.round((m.current.frames * 1000) / (now - m.current.since)), calls: gl.info.render.calls, triangles: gl.info.render.triangles });
    m.current = { frames: 0, since: now };
  });
  return null;
}

export function OfficeView({ sim, view, evening, selected, onSelect, running, onSample }) {
  const boss = useMemo(() => ({ activity: 'work', settled: 1, since: 0, moving: 0, stride: 0, pose: null, spot: sim.office.spots.boss[0] }), [sim]);
  return (
    <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={[1, 2]} camera={{ fov: 27, near: 1, far: 120 }} frameloop={running ? 'always' : 'never'}
      gl={{ alpha: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.12 }}>
      <Look.Provider value={LOOK}>
        <Clockwork sim={sim} boss={boss} />
        <Lights office={sim.office} evening={evening} />
        <Building office={sim.office} evening={evening} />
        <LiveThings sim={sim} key={sim.office.projectCount} />
        <Boss boss={boss} />
        {sim.employees.map((e) => <Employee key={e.id} e={e} sim={sim} selected={e.id === selected} onSelect={onSelect} />)}
        <Camera office={sim.office} view={view} />
        <Meter onSample={onSample} />
      </Look.Provider>
    </Canvas>
  );
}
