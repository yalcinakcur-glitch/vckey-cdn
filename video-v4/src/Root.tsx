import React from 'react';
import { Composition, Still } from 'remotion';
import { Cover16x9, Cover16x9PropsSchema } from './Cover16x9';
import { FormatV4 } from './FormatV4';
import { FormatV5Long16x9 } from './FormatV5Long16x9';
import { CANVAS_H, CANVAS_W, FPS } from './lib/safe';
import { FormatV4Props, FormatV4PropsSchema } from './lib/schema';

const DEFAULT_PROPS: FormatV4Props = {
  jobId: 'proto-01-bugatti-exotics',
  durationSec: 38,
  audioSrc: '',
  logoSrc: 'brand/vckey-key-logo.png',
  websiteDomain: 'VICECITYKEY.COM',
  overviewMapSrc: 'staged/overview_4k.webp',
  patches: [],
  pins: [],
  scenes: [],
  headers: [],
  words: [],
  enableAnalogGlitchFx: false,
  showSafeZoneDebug: false,
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="FormatV4"
        component={FormatV4}
        width={CANVAS_W}
        height={CANVAS_H}
        fps={FPS}
        durationInFrames={38 * FPS}
        schema={FormatV4PropsSchema}
        defaultProps={DEFAULT_PROPS}
        calculateMetadata={({ props }) => {
          return {
            durationInFrames: Math.max(60, Math.ceil(props.durationSec * FPS)),
            fps: FPS,
            width: CANVAS_W,
            height: CANVAS_H,
          };
        }}
      />
      <Composition
        id="FormatV5Long16x9"
        component={FormatV5Long16x9}
        width={1920}
        height={1080}
        fps={FPS}
        durationInFrames={420 * FPS}
        schema={FormatV4PropsSchema}
        defaultProps={DEFAULT_PROPS}
        calculateMetadata={({ props }) => {
          return {
            durationInFrames: Math.max(60, Math.ceil(props.durationSec * FPS)),
            fps: FPS,
            width: 1920,
            height: 1080,
          };
        }}
      />
      <Still
        id="Cover16x9"
        component={Cover16x9}
        width={1280}
        height={720}
        schema={Cover16x9PropsSchema}
        defaultProps={{
          jobId: 'cover-default',
          heroImgSrc: '',
          map3dImgSrc: '',
          logoSrc: 'brand/vckey-key-logo.png',
          accentColor: '#FACC15',
          headlineLine1: 'GTA 6 SECRET',
          headlineLine2: '16K 3D MAP PIN!',
          pillText: 'VICECITYKEY.COM',
        }}
      />
    </>
  );
};
