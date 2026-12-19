import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import {mulberry32} from './theme';

export type Cam = {pos: [number, number, number]; target: [number, number, number]; fov: number};

export const W = 1920;
export const H = 1080;

/** Applies a camera pose every frame (Remotion renders frames independently). */
export const CameraRig: React.FC<{cam: Cam}> = ({cam}) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  camera.position.set(...cam.pos);
  camera.up.set(0, 0, 1);
  camera.lookAt(...cam.target);
  if (camera.fov !== cam.fov) {
    camera.fov = cam.fov;
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
  return null;
};

/** Project a 3D point to screen pixels with the same camera, for HTML labels. */
export const project = (cam: Cam, p: THREE.Vector3 | [number, number, number], w = W, h = H) => {
  const c = new THREE.PerspectiveCamera(cam.fov, w / h, 0.1, 500);
  c.position.set(...cam.pos);
  c.up.set(0, 0, 1);
  c.lookAt(...cam.target);
  c.updateMatrixWorld();
  const v = (Array.isArray(p) ? new THREE.Vector3(...p) : p.clone()).project(c);
  return {x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h};
};

export const lerp3 = (a: number[], b: number[], t: number) =>
  a.map((v, i) => v + (b[i] - v) * t) as [number, number, number];

/** Slowly drifting glowing specks for depth. */
export const DustMotes: React.FC<{frame: number; count?: number; spread?: number; color?: string; size?: number; seed?: number}> = ({
  frame,
  count = 220,
  spread = 14,
  color = '#9dffc8',
  size = 0.05,
  seed = 3,
}) => {
  const base = useMemo(() => {
    const r = mulberry32(seed);
    return Array.from({length: count}, () => [
      (r() - 0.5) * spread * 2,
      (r() - 0.5) * spread * 2,
      (r() - 0.5) * spread,
      r() * Math.PI * 2,
    ]);
  }, [count, spread, seed]);
  const positions = useMemo(() => new Float32Array(count * 3), [count]);
  base.forEach(([x, y, z, ph], i) => {
    positions[i * 3] = x + 0.4 * Math.sin(frame / 90 + ph);
    positions[i * 3 + 1] = y + 0.4 * Math.cos(frame / 110 + ph);
    positions[i * 3 + 2] = z + 0.3 * Math.sin(frame / 70 + ph * 2);
  });
  return (
    <points key={frame}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={color} size={size} sizeAttenuation transparent opacity={0.55} depthWrite={false} />
    </points>
  );
};
