import {Composition} from 'remotion';
import {StomataEpisode} from './episodes/stomata/Episode';
import stomata from './episodes/stomata/timeline.json';

export const Root: React.FC = () => (
  <Composition
    id="Ep01-Stomata"
    component={StomataEpisode}
    durationInFrames={stomata.totalFrames}
    fps={stomata.fps}
    width={1920}
    height={1080}
  />
);
