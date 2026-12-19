import {loadFont} from '@remotion/fonts';
import {staticFile} from 'remotion';

// Inter (SIL Open Font License), bundled in public/fonts so renders work offline.
export const fontFamily = 'Inter';
for (const weight of ['400', '600', '800']) {
  loadFont({family: fontFamily, url: staticFile(`fonts/inter-latin-${weight}-normal.woff2`), weight});
}

export const theme = {
  bg: '#03141c',
  bgDeep: '#010a10',
  accent: '#7CFFB2',
  accentWarm: '#FFC86B',
  water: '#4FC3FF',
  potassium: '#C58CFF',
  aba: '#FF9A3C',
  text: '#F2FBF7',
  textDim: 'rgba(242,251,247,0.72)',
  panel: 'rgba(3,20,28,0.62)',
  panelBorder: 'rgba(124,255,178,0.35)',
};

/** Seeded PRNG so every Remotion render tab builds identical scenes. */
export const mulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
/** 0→1 between a and b (eased). */
export const ramp = (x: number, a: number, b: number) => smooth((x - a) / (b - a));
