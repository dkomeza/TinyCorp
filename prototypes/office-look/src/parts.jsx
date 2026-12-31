// Building blocks shared by the style comparison and the office plan.
import { createContext, useContext, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { geometryFor } from './geometry.js';
import { BODY, CHARACTERS, PALETTES, ROOM } from './specs.js';

export const Look = createContext(null);

const toonSteps = new THREE.DataTexture(new Uint8Array([150, 215, 255]), 3, 1, THREE.RedFormat);
toonSteps.needsUpdate = true;

export const MATERIALS = {
  low: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
  voxel: new THREE.MeshLambertMaterial({ vertexColors: true }),
  toon: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonSteps }),
};

const outline = new THREE.MeshBasicMaterial({ color: '#43315a', side: THREE.BackSide });
outline.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.011;');
};

const FACE = { low: '#3a2a2c', voxel: '#2d2326', toon: '#43315a' };

// One draw call per object: all its shapes are merged, with colours stored on the vertices.
export function Item({ id, prims, plain, palette, ...props }) {
  const { style } = useContext(Look);
  const geometry = geometryFor(id, prims, palette ?? PALETTES[style], style);
  return (
    <group {...props}>
      <mesh geometry={geometry} material={MATERIALS[style]} castShadow receiveShadow />
      {style === 'toon' && !plain && <mesh geometry={geometry} material={outline} />}
    </group>
  );
}

function Face({ actor }) {
  const { style, expression } = useContext(Look);
  const { z, y } = CHARACTERS[style].face;
  const eyes = useRef([]);
  const brows = useRef([]);
  const mouth = useRef([]);
  const eyeX = style === 'voxel' ? 0.1 : 0.075;
  useFrame(() => {
    const p = actor.pose;
    if (!p) return;
    const live = expression !== 'body';
    const [open, brow, lift, smile, wide] = live ? [p.eyes, p.brow, p.browLift, p.smile, p.mouthOpen] : [1, 0, 0, 0.4, 0];
    eyes.current.forEach((m) => { m.scale.y = Math.max(open, 0.15) * (1 + lift * 0.12); });
    brows.current.forEach((m, i) => {
      m.position.y = y + 0.062 + lift * 0.016;
      m.rotation.z = (i ? -1 : 1) * brow;
    });
    mouth.current.forEach((m, i) => {
      m.position.y = y - 0.085 + (i === 1 ? -wide * 0.012 : smile * 0.013);
      m.scale.y = i === 1 ? 1 + wide * 2.6 : 1;
      m.rotation.z = i === 1 ? 0 : (i ? 1 : -1) * smile * 0.45;
    });
  });
  const material = <meshBasicMaterial color={FACE[style]} toneMapped={false} />;
  const eye = style === 'voxel' ? <boxGeometry args={[0.05, 0.075, 0.012]} /> : <sphereGeometry args={[1, 14, 10]} />;
  return (
    <group position-z={z}>
      {[-eyeX, eyeX].map((x, i) => (
        <group key={x} position={[x, y, style === 'toon' ? -0.012 : 0]} scale={style === 'voxel' ? 1 : style === 'toon' ? [0.026, 0.038, 0.012] : [0.02, 0.029, 0.01]}>
          <mesh ref={(m) => { if (m) eyes.current[i] = m; }}>{eye}{material}</mesh>
        </group>
      ))}
      {[-eyeX, eyeX].map((x, i) => (
        <mesh key={x} ref={(m) => { if (m) brows.current[i] = m; }} position={[x, y + 0.062, style === 'toon' ? -0.008 : 0.003]}>
          <boxGeometry args={[0.055, 0.013, 0.014]} />{material}
        </mesh>
      ))}
      {[-0.027, 0, 0.027].map((x, i) => (
        <mesh key={x} ref={(m) => { if (m) mouth.current[i] = m; }} position={[x, y - 0.085, style === 'toon' ? -0.006 : 0.002]}>
          <boxGeometry args={[0.03, 0.012, 0.012]} />{material}
        </mesh>
      ))}
    </group>
  );
}

// person: optional { id, spec, palette } for someone who looks different from the default.
export function CodedCharacter({ actor, person }) {
  const { style } = useContext(Look);
  const spec = person?.spec ?? CHARACTERS[style];
  const own = (part) => ({ id: person ? `${part}-${person.id}` : part, prims: spec[part], palette: person?.palette });
  const j = useRef({});
  const joint = (name) => (o) => { if (o) j.current[name] = o; };
  useFrame(() => {
    const p = actor.pose;
    const r = j.current;
    if (!p) return;
    r.hips.position.y = p.hip;
    r.torso.rotation.set(p.lean, p.twist, 0);
    r.head.rotation.set(p.nod, p.look, p.tilt);
    r.armL.rotation.set(-p.armL, 0, p.armLOut);
    r.armR.rotation.set(-p.armR, 0, -p.armROut);
    r.elbowL.rotation.x = -p.elbowL;
    r.elbowR.rotation.x = -p.elbowR;
    r.legL.rotation.x = -p.legL;
    r.legR.rotation.x = -p.legR;
    r.kneeL.rotation.x = p.kneeL;
    r.kneeR.rotation.x = p.kneeR;
    r.mug.visible = actor.hasMug;
  });
  const arm = (side, x) => (
    <group ref={joint(`arm${side}`)} position={[x, BODY.shoulderY, 0]}>
      <Item {...own('upperArm')} />
      <group ref={joint(`elbow${side}`)} position-y={-BODY.upperArm}>
        <Item {...own('foreArm')} />
        {side === 'R' && <group ref={joint('mug')} position={[0, -0.17, 0.05]} rotation-x={1.7}><Item id="mug" prims={ROOM.mug} position-y={-0.05} /></group>}
      </group>
    </group>
  );
  const leg = (side, x) => (
    <group ref={joint(`leg${side}`)} position-x={x}>
      <Item {...own('thigh')} />
      <group ref={joint(`knee${side}`)} position-y={-BODY.thigh}><Item {...own('shin')} /></group>
    </group>
  );
  return (
    <group ref={joint('hips')} position-y={0.4}>
      <group ref={joint('torso')}>
        <Item {...own('torso')} />
        <group ref={joint('head')} position-y={BODY.neckY}>
          <Item {...own('head')} />
          <Face actor={actor} />
        </group>
        {arm('L', style === 'voxel' ? 0.2 : BODY.shoulderX)}
        {arm('R', style === 'voxel' ? -0.2 : -BODY.shoulderX)}
      </group>
      {leg('L', 0.075)}
      {leg('R', -0.075)}
    </group>
  );
}

export function bubbleTexture(text, color, background) {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  const font = '700 74px system-ui, sans-serif';
  g.font = font;
  const width = Math.max(128, g.measureText(text).width + 64);
  canvas.width = width;
  canvas.height = 160;
  g.font = font;
  g.fillStyle = background;
  g.beginPath();
  g.roundRect(4, 4, width - 8, 120, 44);
  g.moveTo(width / 2 - 22, 122);
  g.lineTo(width / 2, 156);
  g.lineTo(width / 2 + 22, 122);
  g.fill();
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, width / 2, 68);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { texture, aspect: width / 160 };
}

let bubbles;
export const getBubbles = () => (bubbles ??= {
  needs: bubbleTexture('?', '#4a3200', '#ffd257'),
  failed: bubbleTexture('!', '#ffffff', '#d8453a'),
  out: bubbleTexture('Zz  back 14:00', '#33405f', '#e8edf8'),
});

export function Glow({ color, strength = 1, children, ...props }) {
  const value = useMemo(() => new THREE.Color(color).multiplyScalar(strength), [color, strength]);
  return <mesh {...props}>{children}<meshBasicMaterial color={value} toneMapped={false} /></mesh>;
}

