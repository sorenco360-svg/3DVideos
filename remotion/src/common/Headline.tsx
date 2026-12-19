import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {fontFamily, theme} from './theme';

/** Two-line hook headline that pops in on frame 0 (Shorts safe area). */
export const Headline: React.FC<{lines: [string, string]; end: number; top?: number}> = ({lines, end, top = 270}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = spring({frame: f, fps, config: {damping: 12, stiffness: 220}});
  const pop2 = spring({frame: f - 5, fps, config: {damping: 12, stiffness: 220}});
  const out = interpolate(f, [end - 12, end], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const line = (text: string, p: number, color: string) => (
    <div style={{transform: `scale(${0.6 + 0.4 * p})`, opacity: Math.min(1, p * 1.5), color}}>{text}</div>
  );
  return (
    <AbsoluteFill style={{alignItems: 'center', paddingTop: top, opacity: out}}>
      <div style={{fontFamily, fontWeight: 800, fontSize: 100, lineHeight: 1.05, textAlign: 'center', letterSpacing: 1, textShadow: '0 6px 30px rgba(0,0,0,0.85)'}}>
        {line(lines[0], pop, theme.text)}
        {line(lines[1], pop2, theme.accent)}
      </div>
    </AbsoluteFill>
  );
};
