import {Composition} from 'remotion';
import {StomataEpisode} from './episodes/stomata/Episode';
import stomata from './episodes/stomata/timeline.json';
import {StomataShort} from './episodes/stomata-short/Episode';
import stomataShort from './episodes/stomata-short/timeline.json';
import {EyeColorShort} from './episodes/eyecolor/Episode';
import eyeColor from './episodes/eyecolor/timeline.json';
import {OctopusShort} from './episodes/octopus/Episode';
import octopus from './episodes/octopus/timeline.json';

export const Root: React.FC = () => (
  <>
  <Composition
    id="Ep03-Octopus-Short"
    component={OctopusShort}
    durationInFrames={octopus.totalFrames}
    fps={octopus.fps}
    width={1080}
    height={1920}
  />
  <Composition
    id="Ep02-EyeColor-Short"
    component={EyeColorShort}
    durationInFrames={eyeColor.totalFrames}
    fps={eyeColor.fps}
    width={1080}
    height={1920}
  />
  <Composition
    id="Ep01-Stomata-Short"
    component={StomataShort}
    durationInFrames={stomataShort.totalFrames}
    fps={stomataShort.fps}
    width={1080}
    height={1920}
  />
  <Composition
    id="Ep01-Stomata"
    component={StomataEpisode}
    durationInFrames={stomata.totalFrames}
    fps={stomata.fps}
    width={1920}
    height={1080}
  />
  </>
);
