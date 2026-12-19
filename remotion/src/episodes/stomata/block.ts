import {Cam, lerp3} from '../../common/three-utils';
import {clamp01, ramp, smooth} from '../../common/theme';
import type {StomaState} from './Scenes';

export type TScene = {id: string; start: number; duration: number; voiceStart: number; voiceFrames: number; text: string};

/** Fraction of a scene's narration that has been spoken at local frame f. */
export const vp = (sc: TScene, f: number) => clamp01((f - sc.voiceStart) / sc.voiceFrames);
/** Local frame at which a fraction of the narration is reached. */
export const at = (sc: TScene, frac: number) => Math.round(sc.voiceStart + frac * sc.voiceFrames);

/**
 * The continuous stoma close-up spanning four scenes:
 * intro (guard cells) → opening → gas exchange → closing.
 * `portrait` uses a wider vertical lens for 9:16 framing.
 */
export const makeStomaBlock = (
  sIntro: TScene,
  sOpen: TScene,
  sGas: TScene,
  sClose: TScene,
  portrait = false,
) => {
  const B0 = sIntro.start;
  const local = (sc: TScene, g: number) => g - (sc.start - B0);
  const length = sClose.start + sClose.duration - B0;

  const cam = (g: number): Cam => {
    const t3 = sIntro.duration;
    const t4 = t3 + sOpen.duration;
    const t5 = t4 + sGas.duration;
    const t6 = t5 + sClose.duration;
    const keys: [number, number[], number[]][] = [
      [0, [0, -9.8, 8.2], [0, 0, -0.2]],
      [t3, [0, -7.4, 6.2], [0, 0, -0.2]],
      [t4 - 20, [1.6, -7.3, 5.9], [0, 0, -0.1]],
      [Math.min(t4 + 70, t5 - 10), [3.4, -8.2, 3.6], [0, 0, 0.6]],
      [t5, [3.0, -8.4, 4.2], [0, 0, 0.5]],
      [Math.min(t5 + 60, t6 - 10), [-0.4, -7.6, 6.2], [0, 0, -0.2]],
      [t6, [-0.8, -6.9, 5.8], [0, 0, -0.2]],
    ];
    let i = 0;
    while (i < keys.length - 2 && g > keys[i + 1][0]) i++;
    const [ta, pa, la] = keys[i];
    const [tb, pb, lb] = keys[i + 1];
    const k = smooth((g - ta) / (tb - ta));
    let pos = lerp3(pa, pb, k);
    const target = lerp3(la, lb, k);
    return {pos, target, fov: portrait ? 50 : 38};
  };

  const state = (g: number): StomaState => {
    const f3 = local(sIntro, g);
    const f4 = local(sOpen, g);
    const f5 = local(sGas, g);
    const f6 = local(sClose, g);
    const p4 = vp(sOpen, f4);
    const p6 = vp(sClose, f6);
    const in4 = f4 >= 0;
    const in5 = f5 >= 0;
    const in6 = f6 >= 0;
    const breathe = f3 < sIntro.duration ? 0.04 * Math.sin(f3 / 14) : 0;
    let open = 0.14 + breathe;
    if (in4) open = 0.14 + 0.86 * ramp(p4, 0.62, 0.97);
    if (in6) open = 1 - ramp(p6, 0.62, 0.95);
    const swell = in6 ? 1 - ramp(p6, 0.55, 0.92) : in4 ? ramp(p4, 0.55, 0.95) : 0;
    const light = in6 ? 1 - 0.85 * ramp(p6, 0, 0.18) : in4 ? 0.55 + 0.45 * ramp(p4, 0, 0.15) : 0.55;
    const potassium = in4 ? ramp(p4, 0.15, 0.45) : 0;
    const potassiumVis = in5 ? 1 - ramp(f5, 0, 20) : in4 ? ramp(p4, 0.12, 0.2) : 0;
    const waterIn = in4 ? ramp(p4, 0.42, 0.68) : 0;
    const waterVis = in6 ? 1 - ramp(p6, 0.44, 0.47) : in4 ? ramp(p4, 0.4, 0.46) : 0;
    const waterOut = in6 ? ramp(p6, 0.45, 0.8) : 0;
    const gas = in6 ? 1 - ramp(f6, 0, 20) : in5 ? ramp(f5, 0, 20) : 0;
    const aba = in6 ? ramp(p6, 0.22, 0.5) : 0;
    const abaVis = in6 ? ramp(p6, 0.2, 0.26) * (1 - ramp(p6, 0.85, 1)) : 0;
    return {open, swell, light, potassium, potassiumVis, waterIn, waterVis, waterOut, gas, aba, abaVis, frame: g};
  };

  const night = (g: number) => {
    const f6 = local(sClose, g);
    return f6 >= 0 ? ramp(vp(sClose, f6), 0, 0.18) : 0;
  };

  return {B0, length, local, cam, state, night};
};
