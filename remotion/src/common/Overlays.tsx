import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig, random} from 'remotion';
import {fontFamily, theme, ramp} from './theme';

const fadeIn = (frame: number, start: number, len = 12) =>
  interpolate(frame, [start, start + len], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

/** Documentary finish: vignette + subtle animated grain. */
export const FilmLook: React.FC = () => {
  const frame = useCurrentFrame();
  const seed = Math.floor(random(frame) * 1000);
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      <AbsoluteFill
        style={{background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%)'}}
      />
      <svg width="100%" height="100%" style={{position: 'absolute', opacity: 0.07, mixBlendMode: 'overlay'}}>
        <filter id={`grain${seed}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={seed} />
        </filter>
        <rect width="100%" height="100%" filter={`url(#grain${seed})`} />
      </svg>
    </AbsoluteFill>
  );
};

/** Fade from/to black at the edges of a sequence. */
export const EdgeFade: React.FC<{inFrames?: number; outFrames?: number}> = ({inFrames = 12, outFrames = 12}) => {
  const frame = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();
  const o = Math.max(
    inFrames ? interpolate(frame, [0, inFrames], [1, 0], {extrapolateRight: 'clamp'}) : 0,
    outFrames
      ? interpolate(frame, [durationInFrames - outFrames, durationInFrames], [0, 1], {extrapolateLeft: 'clamp'})
      : 0,
  );
  return <AbsoluteFill style={{background: '#000', opacity: o, pointerEvents: 'none'}} />;
};

/** Burned-in captions: chunks of narration timed by character count. */
export const Captions: React.FC<{text: string; startFrame: number; durationFrames: number}> = ({
  text,
  startFrame,
  durationFrames,
}) => {
  const frame = useCurrentFrame();
  const chunks = React.useMemo(() => splitCaption(text), [text]);
  const total = chunks.reduce((s, c) => s + c.length, 0);
  let acc = 0;
  const local = frame - startFrame;
  let current = -1;
  const bounds = chunks.map((c) => {
    const a = (acc / total) * durationFrames;
    acc += c.length;
    const b = (acc / total) * durationFrames;
    return [a, b];
  });
  bounds.forEach(([a, b], i) => {
    if (local >= a && local < b + (i === chunks.length - 1 ? 18 : 0)) current = i;
  });
  if (current < 0) return null;
  const [a] = bounds[current];
  const o = interpolate(local, [a, a + 5], [0, 1], {extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 70}}>
      <div
        style={{
          fontFamily,
          fontWeight: 600,
          fontSize: 44,
          color: theme.text,
          background: 'rgba(0,0,0,0.5)',
          padding: '12px 28px',
          borderRadius: 14,
          maxWidth: 1500,
          textAlign: 'center',
          lineHeight: 1.3,
          opacity: o,
          textShadow: '0 2px 8px rgba(0,0,0,0.6)',
        }}
      >
        {chunks[current]}
      </div>
    </AbsoluteFill>
  );
};

const splitCaption = (text: string): string[] => {
  const parts = text.split(/(?<=[.,;!?])\s+/);
  const out: string[] = [];
  for (const p of parts) {
    const words = p.split(' ');
    if (p.length <= 64) out.push(p);
    else {
      const mid = Math.ceil(words.length / 2);
      out.push(words.slice(0, mid).join(' '), words.slice(mid).join(' '));
    }
  }
  // merge very short fragments into the previous chunk
  return out.reduce<string[]>((acc, c) => {
    if (acc.length && c.split(' ').length <= 2) acc[acc.length - 1] += ' ' + c;
    else acc.push(c);
    return acc;
  }, []);
};

/** Label with a leader line pointing at (x, y) in screen pixels. */
export const Callout: React.FC<{
  text: string;
  sub?: string;
  x: number;
  y: number;
  lx: number;
  ly: number;
  start: number;
  color?: string;
}> = ({text, sub, x, y, lx, ly, start, color = theme.accent}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const o = fadeIn(frame, start, 14);
  const draw = fadeIn(frame, start, 18);
  const ex = x + (lx - x) * draw;
  const ey = y + (ly - y) * draw;
  const right = lx >= x;
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      <svg width={width} height={height} style={{position: 'absolute'}}>
        <circle cx={x} cy={y} r={9 * o} fill="none" stroke={color} strokeWidth={3} opacity={o} />
        <circle cx={x} cy={y} r={3.5} fill={color} opacity={o} />
        <line x1={x} y1={y} x2={ex} y2={ey} stroke={color} strokeWidth={2.5} opacity={o} />
      </svg>
      <div
        style={{
          position: 'absolute',
          left: right ? lx + 12 : undefined,
          right: right ? undefined : width - lx + 12,
          top: ly - 30,
          opacity: interpolate(frame, [start + 8, start + 20], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          }),
          fontFamily,
          color: theme.text,
          textAlign: right ? 'left' : 'right',
          textShadow: '0 2px 10px rgba(0,0,0,0.95), 0 0 3px rgba(0,0,0,0.9)',
          whiteSpace: 'nowrap',
        }}
      >
        <div style={{fontSize: 40, fontWeight: 800, color, letterSpacing: 1}}>{text}</div>
        {sub ? <div style={{fontSize: 26, color: theme.textDim, marginTop: 2}}>{sub}</div> : null}
      </div>
    </AbsoluteFill>
  );
};

/** Numbered process steps that appear one after another (top-left panel). */
export const StepList: React.FC<{title: string; steps: {text: string; at: number; color?: string}[]; start?: number; style?: React.CSSProperties}> = ({
  title,
  steps,
  start = 0,
  style,
}) => {
  const frame = useCurrentFrame();
  const o = fadeIn(frame, start, 14);
  return (
    <div
      style={{
        position: 'absolute',
        left: 70,
        top: 70,
        width: 560,
        padding: '26px 30px',
        background: theme.panel,
        border: `1.5px solid ${theme.panelBorder}`,
        borderRadius: 18,
        fontFamily,
        color: theme.text,
        opacity: o,
        backdropFilter: 'blur(6px)',
        ...style,
      }}
    >
      <div style={{fontSize: 26, fontWeight: 800, letterSpacing: 3, color: theme.accent, marginBottom: 14}}>
        {title.toUpperCase()}
      </div>
      {steps.map((s, i) => {
        const so = fadeIn(frame, s.at, 12);
        const active = frame >= s.at && (i === steps.length - 1 || frame < steps[i + 1].at);
        return (
          <div
            key={i}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 16,
              margin: '12px 0',
              opacity: so * (active ? 1 : 0.55),
              transform: `translateX(${(1 - so) * -20}px)`,
            }}
          >
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 21,
                flexShrink: 0,
                background: s.color ?? theme.accent,
                color: '#03141c',
                fontWeight: 800,
                fontSize: 24,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {i + 1}
            </div>
            <div style={{fontSize: 30, fontWeight: active ? 600 : 400}}>{s.text}</div>
          </div>
        );
      })}
    </div>
  );
};

/** Colour legend (bottom-right panel). */
export const Legend: React.FC<{items: {label: string; colors: string[]; dir?: string}[]; start: number; style?: React.CSSProperties}> = ({
  items,
  start,
  style,
}) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        position: 'absolute',
        right: 70,
        top: 70,
        padding: '22px 28px',
        background: theme.panel,
        border: `1.5px solid ${theme.panelBorder}`,
        borderRadius: 18,
        fontFamily,
        color: theme.text,
        opacity: fadeIn(frame, start, 14),
        ...style,
      }}
    >
      {items.map((it, i) => (
        <div
          key={i}
          style={{display: 'flex', alignItems: 'center', gap: 14, margin: '10px 0', opacity: fadeIn(frame, start + i * 10, 12)}}
        >
          <div style={{display: 'flex', gap: 3, width: 70}}>
            {it.colors.map((c, j) => (
              <div key={j} style={{width: 20, height: 20, borderRadius: 10, background: c}} />
            ))}
          </div>
          <div style={{fontSize: 30, fontWeight: 600}}>{it.label}</div>
          {it.dir ? <div style={{fontSize: 26, color: theme.textDim, marginLeft: 6}}>{it.dir}</div> : null}
        </div>
      ))}
    </div>
  );
};

export const Badge: React.FC<{text: string; start: number; x: number; y: number; color?: string}> = ({
  text,
  start,
  x,
  y,
  color = theme.accent,
}) => {
  const frame = useCurrentFrame();
  const o = fadeIn(frame, start, 14);
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        transform: `translateX(-50%) scale(${0.9 + 0.1 * o})`,
        opacity: o,
        fontFamily,
        fontSize: 34,
        fontWeight: 800,
        color: '#03141c',
        background: color,
        padding: '12px 26px',
        borderRadius: 40,
        boxShadow: `0 0 40px ${color}66`,
        whiteSpace: 'nowrap',
      }}
    >
      {text}
    </div>
  );
};

/** Big centred title used for intro/outro. */
export const TitleBlock: React.FC<{kicker?: string; title: string; sub?: string; start: number; end?: number}> = ({
  kicker,
  title,
  sub,
  start,
  end,
}) => {
  const frame = useCurrentFrame();
  const o =
    fadeIn(frame, start, 20) *
    (end === undefined ? 1 : interpolate(frame, [end - 15, end], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
  const rise = ramp(frame, start, start + 30);
  return (
    <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', fontFamily, color: theme.text, opacity: o}}>
      <div style={{textAlign: 'center', transform: `translateY(${(1 - rise) * 30}px)`}}>
        {kicker ? (
          <div style={{fontSize: 30, letterSpacing: 10, color: theme.accent, fontWeight: 600, marginBottom: 18}}>
            {kicker}
          </div>
        ) : null}
        <div style={{fontSize: 120, fontWeight: 800, letterSpacing: 2, textShadow: '0 6px 40px rgba(0,0,0,0.7)'}}>
          {title}
        </div>
        {sub ? <div style={{fontSize: 40, color: theme.textDim, marginTop: 16}}>{sub}</div> : null}
      </div>
    </AbsoluteFill>
  );
};
