import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {mulberry32} from '../../common/theme';

/**
 * One kidney-shaped guard cell: a tube along half an ellipse, thick in the
 * middle and tapering towards the ends where it meets its partner.
 * side = +1 (right cell) or -1 (left cell).
 * open: 0 = pore shut (inner walls touch) … 1 = wide open.
 */
export const guardCellGeometry = (side: 1 | -1, open: number, swell = 0, seg = 72, radial = 28) => {
  const r = 0.5 + 0.09 * swell; // tube radius grows as the cell takes up water
  const b = 1.55; // half-length of the stoma
  const a = r + 0.6 * open; // half-width of the ellipse the cells follow
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const th = -Math.PI / 2 + (Math.PI * i) / seg;
    const c = new THREE.Vector3(side * a * Math.cos(th), b * Math.sin(th), 0);
    const n = new THREE.Vector3((side * Math.cos(th)) / a, Math.sin(th) / b, 0).normalize();
    const rho = r * Math.pow(0.5 + 0.5 * Math.cos(th), 0.45) * 0.9 + r * 0.1;
    for (let j = 0; j <= radial; j++) {
      const ph = (2 * Math.PI * j) / radial;
      const v = c
        .clone()
        .addScaledVector(n, rho * Math.cos(ph))
        .add(new THREE.Vector3(0, 0, rho * Math.sin(ph) * 0.85));
      pos.push(v.x, v.y, v.z);
    }
  }
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < radial; j++) {
      const p = i * (radial + 1) + j;
      const q = p + radial + 1;
      if (side === 1) idx.push(p, q, p + 1, q, q + 1, p + 1);
      else idx.push(p, p + 1, q, q, p + 1, q + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};

/** Points on the centre line of a guard cell (for chloroplasts / ions). */
export const guardCellPoint = (side: 1 | -1, open: number, swell: number, t: number, outward = 0, up = 0) => {
  const r = 0.5 + 0.09 * swell;
  const a = r + 0.6 * open;
  const b = 1.55;
  const th = -Math.PI / 2 + Math.PI * t;
  const n = new THREE.Vector3((side * Math.cos(th)) / a, Math.sin(th) / b, 0).normalize();
  const rho = r * Math.pow(0.5 + 0.5 * Math.cos(th), 0.45) * 0.9 + r * 0.1;
  return new THREE.Vector3(side * a * Math.cos(th), b * Math.sin(th), up * rho * 0.85).addScaledVector(n, outward * rho);
};

export const stomaGeometry = (open: number) =>
  mergeGeometries([guardCellGeometry(1, open, 0, 40, 16), guardCellGeometry(-1, open, 0, 40, 16)]);

/** Leaf blade: flat shape bent into a gentle curve. */
const leafHalfWidth = (y: number) => {
  // matches the outline below closely enough for placing veins
  const t = (y + 2) / 4.6;
  return 1.25 * Math.sin(Math.PI * Math.pow(Math.min(Math.max(t, 0), 1), 0.8));
};
export const leafZ = (x: number, y: number) => -0.28 * x * x + 0.1 * Math.sin(y * 1.3) - 0.04 * y;

/** Higher-resolution leaf: triangulated grid inside the outline (bends smoothly). */
export const leafGridGeometry = (nx = 90, ny = 140) => {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const y0 = -2;
  const y1 = 2.6;
  for (let j = 0; j <= ny; j++) {
    const y = y0 + ((y1 - y0) * j) / ny;
    const w = leafHalfWidth(y);
    for (let i = 0; i <= nx; i++) {
      const x = -w + (2 * w * i) / nx;
      pos.push(x, y, leafZ(x, y));
      uv.push(i / nx, j / ny);
    }
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const p = j * (nx + 1) + i;
      const q = p + nx + 1;
      idx.push(p, p + 1, q, q, p + 1, q + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};

export const veinGeometries = () => {
  const lift = 0.012;
  const pt = (x: number, y: number) => new THREE.Vector3(x, y, leafZ(x, y) + lift);
  const geoms: THREE.BufferGeometry[] = [];
  const mid: THREE.Vector3[] = [];
  for (let k = 0; k <= 30; k++) mid.push(pt(0, -2.0 + (4.5 * k) / 30));
  geoms.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mid), 80, 0.035, 8));
  for (let k = 1; k <= 7; k++) {
    const yb = -1.6 + k * 0.52;
    for (const s of [1, -1]) {
      const pts: THREE.Vector3[] = [];
      for (let m = 0; m <= 10; m++) {
        const t = m / 10;
        const yy = yb + 0.75 * t * (1 - 0.3 * t);
        const xx = s * leafHalfWidth(yy) * 0.88 * t;
        pts.push(pt(xx, yy));
      }
      geoms.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.016, 6));
    }
  }
  // petiole (stalk)
  const stalk = [pt(0, -2.0), new THREE.Vector3(0.05, -2.6, -0.05), new THREE.Vector3(0.15, -3.3, -0.2)];
  geoms.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stalk), 20, 0.05, 8));
  return mergeGeometries(geoms);
};

/** Wavy "jigsaw" epidermal cells (Voronoi) drawn into a canvas texture. */
export const epidermisTexture = (size = 2048, cells = 20, seed = 7) => {
  const rnd = mulberry32(seed);
  const pts: [number, number][] = [];
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) pts.push([(i + 0.15 + 0.7 * rnd()) / cells, (j + 0.15 + 0.7 * rnd()) / cells]);
  const tint = pts.map(() => 0.9 + 0.2 * rnd());
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let u = px / size;
      let v = py / size;
      // wavy cell walls, like real leaf pavement cells
      u += 0.006 * Math.sin(v * 90) + 0.004 * Math.sin(v * 37 + u * 20);
      v += 0.006 * Math.sin(u * 90) + 0.004 * Math.sin(u * 41 + v * 17);
      const ci = Math.floor(u * cells);
      const cj = Math.floor(v * cells);
      let d1 = 9;
      let d2 = 9;
      let best = 0;
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          const ii = ci + di;
          const jj = cj + dj;
          if (ii < 0 || jj < 0 || ii >= cells || jj >= cells) continue;
          const k = jj * cells + ii;
          const dx = pts[k][0] - u;
          const dy = pts[k][1] - v;
          const d = dx * dx + dy * dy;
          if (d < d1) {
            d2 = d1;
            d1 = d;
            best = k;
          } else if (d < d2) d2 = d;
        }
      const edge = (Math.sqrt(d2) - Math.sqrt(d1)) * cells; // 0 at wall
      const wall = Math.min(1, edge / 0.06);
      const pillow = 1 - Math.min(1, Math.sqrt(d1) * cells * 0.9) * 0.25;
      const t = tint[best] * pillow;
      const o = (py * size + px) * 4;
      img.data[o] = (40 + 75 * t) * wall + 18 * (1 - wall);
      img.data[o + 1] = (110 + 90 * t) * wall + 60 * (1 - wall);
      img.data[o + 2] = (70 + 60 * t) * wall + 38 * (1 - wall);
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
};
