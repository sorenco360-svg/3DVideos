import React from 'react';
import {AbsoluteFill, Sequence, interpolate, useCurrentFrame} from 'remotion';
import timeline from './timeline.json';
import {Badge, Callout, Captions, EdgeFade, FilmLook, Legend, StepList, TitleBlock} from '../../common/Overlays';
import {Cam, lerp3, project} from '../../common/three-utils';
import {ramp, smooth, theme} from '../../common/theme';
import {at, makeStomaBlock, vp} from './block';
import {FIELD_SCALE, FIELD_STOMATA, FieldScene, LeafScene, StomaScene} from './Scenes';
import {guardCellPoint} from './geometry';

type Scene = (typeof timeline.scenes)[number];
const S = Object.fromEntries(timeline.scenes.map((s) => [s.id, s])) as Record<string, Scene>;


const Background: React.FC<{night?: number}> = ({night = 0}) => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(ellipse at 50% 40%, ${night > 0.5 ? '#0b1838' : '#0b3a35'} 0%, ${theme.bg} 55%, ${theme.bgDeep} 100%)`,
    }}
  />
);

/* ---------------- Scene 1: title + leaf ---------------- */
const Intro: React.FC = () => {
  const f = useCurrentFrame();
  const sc = S.s1;
  const push = ramp(f, sc.duration - 45, sc.duration);
  const ang = -0.35 + f * 0.0016;
  const dist = 9.5 - 1.2 * smooth(f / sc.duration) - 6.5 * push;
  const cam: Cam = {pos: [Math.sin(ang) * dist, -Math.cos(ang) * dist, 1.4 + 0.6 * push], target: [0, 0, 0.6], fov: 35};
  return (
    <AbsoluteFill>
      <Background />
      <LeafScene cam={cam} sway={f / 35} />
      <TitleBlock kicker="EPISODE 01  ·  MICRO WORLDS" title="How a Leaf Breathes" sub="The hidden doors called stomata" start={12} end={sc.voiceStart + 35} />
      <Captions text={sc.text} startFrame={sc.voiceStart} durationFrames={sc.voiceFrames} />
      <EdgeFade inFrames={20} outFrames={8} />
    </AbsoluteFill>
  );
};

/* ---------------- Scene 2: dive to the surface ---------------- */
const fieldCam = (f: number): Cam => {
  // linger high (field of many pores), then dive in
  const k = smooth(Math.pow(f / S.s2.duration, 1.8));
  return {pos: lerp3([0.5, -6, 30], [0, -7.2, 6.4], k), target: lerp3([0, 0, 0], [0, 0, -0.2], k), fov: 40};
};
const Dive: React.FC = () => {
  const f = useCurrentFrame();
  const sc = S.s2;
  const cam = fieldCam(f);
  const zoom = interpolate(f, [0, 18], [1.35, 1], {extrapolateRight: 'clamp'});
  // label three stomata near the centre
  const targets = FIELD_STOMATA.filter((s) => Math.hypot(s.x, s.y) < 7 && Math.hypot(s.x, s.y) > 2).slice(0, 2);
  const labelAt = at(sc, 0.2);
  const pts = targets.map((t) => project(cam, [t.x, t.y, 0.25]));
  const centre = project(cam, [0, 0, 0.3 * FIELD_SCALE]);
  const show = f < at(sc, 0.75);
  return (
    <AbsoluteFill>
      <Background />
      <AbsoluteFill style={{transform: `scale(${zoom})`}}>
        <FieldScene cam={cam} />
      </AbsoluteFill>
      {show ? (
        <>
          <Callout text="Stomata" sub="tiny pores on the leaf surface" x={centre.x} y={centre.y} lx={centre.x + 330} ly={centre.y - 230} start={labelAt} />
          {pts.map((p, i) => (
            <svg key={i} width={1920} height={1080} style={{position: 'absolute', opacity: ramp(f, labelAt + 10 + i * 6, labelAt + 22 + i * 6)}}>
              <circle cx={p.x} cy={p.y} r={34} fill="none" stroke={theme.accent} strokeWidth={2.5} strokeDasharray="6 6" />
            </svg>
          ))}
        </>
      ) : null}
      <Badge text="Hundreds per square millimetre" start={at(sc, 0.62)} x={960} y={90} />
      <Captions text={sc.text} startFrame={sc.voiceStart} durationFrames={sc.voiceFrames} />
      <EdgeFade inFrames={10} outFrames={12} />
    </AbsoluteFill>
  );
};

/* ---------------- Scenes 3–6: one continuous close-up ---------------- */
const block = makeStomaBlock(S.s3, S.s4, S.s5, S.s6);
const B0 = block.B0;
const local = (id: string, g: number) => block.local(S[id], g);

const SunRays: React.FC<{o: number}> = ({o}) => (
  <AbsoluteFill
    style={{
      opacity: o,
      mixBlendMode: 'screen',
      background:
        'linear-gradient(200deg, rgba(255,200,107,0.45) 0%, rgba(255,200,107,0.08) 35%, rgba(0,0,0,0) 60%), repeating-linear-gradient(110deg, rgba(255,220,150,0.06) 0px, rgba(255,220,150,0.06) 40px, rgba(0,0,0,0) 40px, rgba(0,0,0,0) 110px)',
    }}
  />
);

const NightTint: React.FC<{o: number}> = ({o}) => (
  <AbsoluteFill style={{opacity: o, mixBlendMode: 'multiply', background: 'linear-gradient(180deg, #1b2a6b 0%, #0a1240 100%)'}} />
);

const StomaBlock: React.FC = () => {
  const g = useCurrentFrame();
  const cam = block.cam(g);
  const s = block.state(g);
  const f3 = local('s3', g);
  const f4 = local('s4', g);
  const f5 = local('s5', g);
  const f6 = local('s6', g);
  const night = block.night(g);
  // anchor labels on the 3D model
  const gcR = project(cam, guardCellPoint(1, s.open, s.swell, 0.62, 1, 0.6));
  const gcL = project(cam, guardCellPoint(-1, s.open, s.swell, 0.38, 1, 0.6));
  const poreP = project(cam, [0, 0.35, 0.05]);
  return (
    <AbsoluteFill>
      <Background night={night} />
      <StomaScene cam={cam} s={s} />
      <SunRays o={f4 >= 0 && f6 < 0 ? ramp(vp(S.s4, f4), 0, 0.15) * (f5 >= 0 ? 0.7 : 1) : 0} />
      <NightTint o={0.4 * night} />

      <Sequence from={0} durationInFrames={S.s3.duration}>
        <Callout text="Guard cell" x={gcR.x} y={gcR.y} lx={gcR.x + 260} ly={gcR.y - 170} start={at(S.s3, 0.12)} />
        <Callout text="Guard cell" x={gcL.x} y={gcL.y} lx={gcL.x - 260} ly={gcL.y - 170} start={at(S.s3, 0.18)} />
        <Callout text="Pore" sub="the stoma itself" x={poreP.x} y={poreP.y} lx={poreP.x + 380} ly={poreP.y + 150} start={at(S.s3, 0.5)} color={theme.accentWarm} />
        <Captions text={S.s3.text} startFrame={S.s3.voiceStart} durationFrames={S.s3.voiceFrames} />
      </Sequence>

      <Sequence from={S.s4.start - B0} durationInFrames={S.s4.duration}>
        <StepList
          title="How the pore opens"
          steps={[
            {text: 'Light arrives', at: at(S.s4, 0.0), color: theme.accentWarm},
            {text: 'K⁺ ions pumped in', at: at(S.s4, 0.15), color: theme.potassium},
            {text: 'Water follows (osmosis)', at: at(S.s4, 0.42), color: theme.water},
            {text: 'Cells swell → pore opens', at: at(S.s4, 0.62), color: theme.accent},
          ]}
        />
        <Captions text={S.s4.text} startFrame={S.s4.voiceStart} durationFrames={S.s4.voiceFrames} />
      </Sequence>

      <Sequence from={S.s5.start - B0} durationInFrames={S.s5.duration}>
        <Legend
          start={10}
          items={[
            {label: 'CO₂', colors: ['#ff4d4d', '#4a5258', '#ff4d4d'], dir: 'in ↓'},
            {label: 'O₂', colors: ['#ff4d4d', '#ff4d4d'], dir: 'out ↑'},
            {label: 'H₂O vapour', colors: ['#f2f7ff', '#ff4d4d', '#f2f7ff'], dir: 'out ↑'},
          ]}
        />
        <Badge text="Most of a plant's water loss happens here" start={at(S.s5, 0.68)} x={960} y={70} color={theme.water} />
        <Captions text={S.s5.text} startFrame={S.s5.voiceStart} durationFrames={S.s5.voiceFrames} />
      </Sequence>

      <Sequence from={S.s6.start - B0} durationInFrames={S.s6.duration}>
        <StepList
          title="How the pore closes"
          steps={[
            {text: 'Night or drought', at: at(S.s6, 0.0), color: '#9db7ff'},
            {text: 'ABA hormone signals', at: at(S.s6, 0.22), color: theme.aba},
            {text: 'Water leaves the cells', at: at(S.s6, 0.45), color: theme.water},
            {text: 'Cells go limp → pore closes', at: at(S.s6, 0.62), color: theme.accent},
          ]}
        />
        <Captions text={S.s6.text} startFrame={S.s6.voiceStart} durationFrames={S.s6.voiceFrames} />
      </Sequence>

      <Sequence from={0} durationInFrames={12}>
        <EdgeFade inFrames={12} outFrames={0} />
      </Sequence>
      <Sequence from={S.s6.start - B0 + S.s6.duration - 14} durationInFrames={14}>
        <EdgeFade inFrames={0} outFrames={14} />
      </Sequence>
    </AbsoluteFill>
  );
};

/* ---------------- Scene 7: pull back + end card ---------------- */
const Outro: React.FC = () => {
  const f = useCurrentFrame();
  const sc = S.s7;
  const k = smooth(f / sc.duration);
  const ang = 0.25 + f * 0.001;
  const dist = 4 + 14 * k;
  const cam: Cam = {pos: [Math.sin(ang) * dist, -Math.cos(ang) * dist, 1.2 + 3 * k], target: [0, 0, 0.4 + 1.5 * k], fov: 38};
  const endStart = sc.voiceStart + sc.voiceFrames + 10;
  return (
    <AbsoluteFill>
      <Background />
      <LeafScene cam={cam} sway={f / 35} extraLeaves={14} />
      <AbsoluteFill style={{background: 'rgba(1,10,16,0.5)', opacity: ramp(f, endStart - 10, endStart + 10)}} />
      <TitleBlock kicker="EPISODE 01  ·  MICRO WORLDS" title="How a Leaf Breathes" sub="Countless tiny doors, opening and closing every day" start={endStart} />
      <Captions text={sc.text} startFrame={sc.voiceStart} durationFrames={sc.voiceFrames} />
      <EdgeFade inFrames={14} outFrames={24} />
    </AbsoluteFill>
  );
};

export const StomataEpisode: React.FC = () => {
  const blockLen = block.length;
  return (
    <AbsoluteFill style={{background: '#000'}}>
      <Sequence from={S.s1.start} durationInFrames={S.s1.duration}>
        <Intro />
      </Sequence>
      <Sequence from={S.s2.start} durationInFrames={S.s2.duration}>
        <Dive />
      </Sequence>
      <Sequence from={S.s3.start} durationInFrames={blockLen}>
        <StomaBlock />
      </Sequence>
      <Sequence from={S.s7.start} durationInFrames={S.s7.duration}>
        <Outro />
      </Sequence>
      <FilmLook />
    </AbsoluteFill>
  );
};
