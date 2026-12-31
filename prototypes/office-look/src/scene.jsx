import { useContext, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import kenney from 'kenney-models';
import manGlb from '../assets/quaternius/man.glb';
import { kenneyGeometry } from './geometry.js';
import { CodedCharacter, getBubbles, Glow, Item, Look, MATERIALS } from './parts.jsx';
import { ROOM } from './specs.js';
import { CHAIR, createActor, stepActor, updatePose } from './motion.js';

const fitted = new Map();
function kenneyFor(name) {
  if (!fitted.has(name)) {
    const geo = kenneyGeometry(kenney[name]);
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox;
    fitted.set(name, geo.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2));
  }
  return fitted.get(name);
}

function Kenney({ name, scale = 0.1354, ...props }) {
  return <mesh geometry={kenneyFor(name)} material={MATERIALS.low} castShadow receiveShadow scale={scale} {...props} />;
}

const man = new Promise((resolve, reject) => {
  const bytes = manGlb.buffer.slice(manGlb.byteOffset, manGlb.byteOffset + manGlb.byteLength);
  new GLTFLoader().parse(bytes, '', resolve, reject);
});

// Plays only the clips that ship with the model. There is none for typing, waving or despair.
function ReadyMadeCharacter({ actor }) {
  const holder = useRef();
  const rig = useRef(null);
  useEffect(() => {
    let live = true;
    man.then((gltf) => {
      if (!live) return;
      const model = cloneSkinned(gltf.scene);
      model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      const mixer = new THREE.AnimationMixer(model);
      const clips = Object.fromEntries(gltf.animations.map((c) => {
        const action = mixer.clipAction(c).play();
        action.setEffectiveWeight(0);
        return [c.name, action];
      }));
      const sit = clips.Man_Sitting;
      sit.time = sit.getClip().duration - 0.01; // the clip is someone sitting down; hold its last frame
      sit.paused = true;
      holder.current.add(model);
      rig.current = { mixer, clips, model };
    });
    return () => { live = false; rig.current?.model.removeFromParent(); rig.current = null; };
  }, []);
  useFrame((_, dt) => {
    if (!rig.current) return;
    const { mixer, clips } = rig.current;
    const walk = actor.moving * (1 - actor.seated);
    clips.Man_Sitting.setEffectiveWeight(actor.seated);
    clips.Man_Walk.setEffectiveWeight(walk);
    clips.Man_Idle.setEffectiveWeight(Math.max(0, 1 - actor.seated - walk));
    mixer.update(Math.min(dt, 0.05));
  });
  return <group ref={holder} scale={0.27} />;
}

function Bubble({ activity }) {
  const ref = useRef();
  const bubble = getBubbles()[activity];
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.y = (activity === 'out' ? 1.2 : 1.42) + Math.sin(clock.elapsedTime * 2.4) * 0.025;
  });
  if (!bubble) return null;
  return (
    <sprite ref={ref} position={[CHAIR.x + (activity === 'out' ? 0.2 : 0), 1.42, 0]} scale={[0.3 * bubble.aspect, 0.3, 1]} renderOrder={10}>
      <spriteMaterial key={activity} map={bubble.texture} depthTest={false} toneMapped={false} transparent />
    </sprite>
  );
}

const SCREEN = { work: '#a9e0ff', coffee: '#6f8fb0', needs: '#ffdf8a', failed: '#ff5a4d', out: '#2c3140' };

function Workplace({ actor, activity }) {
  const { ready, evening } = useContext(Look);
  const chair = useRef();
  const mug = useRef();
  useFrame(() => {
    if (chair.current) chair.current.rotation.y = actor.chairYaw;
    if (mug.current) mug.current.visible = actor.s === 0;
  });
  const lampOn = activity !== 'out';
  const shade = lampOn ? (evening ? '#ffd58a' : '#ffe6b5') : '#a08d70';
  return (
    <>
      <group position={[-0.45, 0, 0]}>
        {ready ? <Kenney name="desk" rotation-y={Math.PI / 2} scale={[0.17, 0.1354, 0.145]} /> : <Item id="desk" prims={ROOM.desk} />}
        <Item id="deskThings" prims={ROOM.deskThings} />
        <group ref={mug} position={[-0.12, 0.52, 0.42]}><Item id="mug" prims={ROOM.mug} /></group>
        <group position={[0.1, 0.52, -0.2]} rotation-y={-0.32}>
          {ready ? <Kenney name="computerScreen" rotation-y={Math.PI / 2} /> : (
            <>
              <Item id="monitor" prims={ROOM.monitor} />
              <Glow color={SCREEN[activity]} position={[-0.029, 0.31, 0]}><boxGeometry args={[0.006, 0.3, 0.54]} /></Glow>
            </>
          )}
        </group>
        {ready ? <Kenney name="computerKeyboard" position={[-0.17, 0.52, 0]} rotation-y={-Math.PI / 2} />
          : <Item id="keyboard" prims={ROOM.keyboard} position={[-0.18, 0.52, 0]} />}
        <group position={[0.16, 0.52, -0.54]}>
          {ready ? <Kenney name="lampSquareTable" /> : (
            <>
              <Item id="lamp" prims={ROOM.lamp} />
              <Glow color={shade} position-y={0.36}><cylinderGeometry args={[0.07, 0.12, 0.16, 8]} /></Glow>
            </>
          )}
        </group>
      </group>
      <group ref={chair} position={CHAIR}>
        {ready ? <Kenney name="chairDesk" scale={0.125} rotation-y={Math.PI} /> : <Item id="chair" prims={ROOM.chair} />}
      </group>
    </>
  );
}

function Room() {
  const { ready, evening } = useContext(Look);
  return (
    <>
      <Item id="floor" prims={ROOM.floor} plain />
      <Item id="walls" prims={ROOM.walls} plain />
      <Item id="rug" prims={ROOM.rug} plain position={[-0.55, 0, 0.1]} />
      <Item id="picture" prims={ROOM.picture} position={[-1.975, 1.2, 0.3]} />
      <Glow color={evening ? '#3a4a80' : '#d5efff'} position={[-0.35, 1.2, -1.68]}><planeGeometry args={[1.3, 0.85]} /></Glow>
      {Array.from({ length: 11 }, (_, i) => (
        <Glow key={i} color={evening ? '#ffcf7a' : '#fff0c9'} position={[-1.85 + i * 0.37, 1.8 - Math.sin((i % 5) / 5 * Math.PI) * 0.1, -1.55]}>
          <sphereGeometry args={[0.028, 8, 6]} />
        </Glow>
      ))}
      {ready ? (
        <>
          <Kenney name="bookcaseOpen" position={[-1.5, 0, -1.42]} />
          <Kenney name="books" position={[-1.6, 0.42, -1.4]} />
          <Kenney name="kitchenCabinet" position={[0.9, 0, -1.3]} />
          <Kenney name="kitchenCabinet" position={[1.48, 0, -1.3]} />
          <Kenney name="kitchenCoffeeMachine" position={[1.2, 0.61, -1.3]} />
          <Kenney name="pottedPlant" position={[-1.65, 0, 1.2]} />
        </>
      ) : (
        <>
          <Item id="shelf" prims={ROOM.shelf} position={[-1.5, 0, -1.42]} />
          <Item id="counter" prims={ROOM.counter} position={[1.2, 0, -1.33]} />
          <Item id="plant" prims={ROOM.plant} position={[-1.65, 0, 1.2]} />
        </>
      )}
    </>
  );
}

function Office({ activity, onBreakDone, offset = 0 }) {
  const { readyCharacter, expression, skip } = useContext(Look);
  const actor = useMemo(() => {
    const a = createActor();
    for (let i = 0; i < skip * 30; i++) stepActor(a, activity, 1 / 30, () => {});
    return a;
  }, []);
  const body = useRef();
  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    stepActor(actor, activity, dt, onBreakDone);
    updatePose(actor, activity, clock.elapsedTime + offset, dt);
    body.current.position.copy(actor.position);
    body.current.rotation.y = actor.yaw;
  });
  return (
    <>
      <Room />
      <Workplace actor={actor} activity={activity} />
      <group ref={body}>{readyCharacter ? <ReadyMadeCharacter actor={actor} /> : <CodedCharacter actor={actor} />}</group>
      {expression === 'bubble' && <Bubble activity={activity} />}
    </>
  );
}

const LIGHT = {
  low: { sky: '#fff0dc', ground: '#a8714c', fill: 1.15, key: '#ffd9a6', power: 2.7 },
  voxel: { sky: '#fff6e8', ground: '#a98766', fill: 1.55, key: '#ffe7c4', power: 2.5 },
  toon: { sky: '#ffffff', ground: '#e8c9c0', fill: 1.35, key: '#fff3de', power: 2.1 },
};

function Lights({ activity, wide }) {
  const { style, evening } = useContext(Look);
  const { sky, ground, fill, key, power } = LIGHT[style];
  const size = wide ? 10 : 3.4;
  return (
    <>
      <hemisphereLight args={[evening ? '#8f94c9' : sky, evening ? '#6a4038' : ground, fill * (evening ? 0.75 : 1)]} />
      <directionalLight key={size} color={evening ? '#93a4e6' : key} intensity={power * (evening ? 0.35 : 1)} position={[3.5, 6, 4.5]} castShadow
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02} shadow-radius={style === 'low' ? 5 : 2}
        shadow-camera-left={-size} shadow-camera-right={size} shadow-camera-top={size} shadow-camera-bottom={-size} />
      <pointLight color="#ffb45e" intensity={activity === 'out' ? 0 : evening ? 2.4 : 0.7} distance={4.5} position={[-0.33, 1.05, -0.45]} />
      <pointLight color="#ffa85c" intensity={evening ? 3.2 : 0.4} distance={5} position={[1.2, 1.6, -0.9]} />
      <pointLight color={SCREEN[activity]} intensity={activity === 'out' ? 0 : activity === 'failed' ? 0.4 : evening ? 0.45 : 0.18} distance={1.6} position={[-0.55, 0.85, 0]} />
    </>
  );
}

function Orbit({ wide }) {
  const { camera, gl, size } = useThree();
  const controls = useRef();
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    Object.assign(c, { enableDamping: true, enablePan: false, minDistance: 3, maxDistance: 40, maxPolarAngle: 1.45, minAzimuthAngle: -0.15, maxAzimuthAngle: 1.7 });
    controls.current = c;
    return () => c.dispose();
  }, [camera, gl]);
  const narrow = size.width < 520;
  useEffect(() => {
    const zoom = (wide ? 2.7 : 1.03) * (narrow ? 1.35 : 1);
    controls.current.target.set(wide ? 6.6 : 0, wide ? 0 : 0.56, wide ? -1.8 : 0);
    camera.position.set(4.0 * zoom, 3.55 * zoom, 6.7 * zoom).add(controls.current.target);
  }, [wide, narrow, camera, gl]);
  useFrame(() => controls.current?.update());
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

const CROWD = ['work', 'needs', 'failed', 'work', 'out', 'work', 'work', 'needs'];

export function Scene({ look, activity, onBreakDone, crowd, running, onSample }) {
  return (
    <Look.Provider value={look}>
      <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={[1, 2]} camera={{ fov: 27, near: 0.5, far: 80 }} frameloop={running ? 'always' : 'never'}
        gl={{ alpha: true, antialias: true, toneMapping: look.style === 'toon' ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping, toneMappingExposure: 1.12 }} key={look.style === 'toon' ? 'toon' : 'lit'}>
        <Look.Provider value={look}>
          <Lights activity={activity} wide={crowd} />
          {crowd ? CROWD.map((a, i) => (
            <group key={i} position={[(i % 4) * 4.4, 0, -Math.floor(i / 4) * 3.7]}><Office activity={a} offset={i * 1.7} onBreakDone={() => {}} /></group>
          )) : <Office activity={activity} onBreakDone={onBreakDone} />}
          <Orbit wide={crowd} />
          <Meter onSample={onSample} />
        </Look.Provider>
      </Canvas>
    </Look.Provider>
  );
}
