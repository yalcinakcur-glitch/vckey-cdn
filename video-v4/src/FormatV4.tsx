import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  interpolate,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { FullBleedStage } from './components/FullBleedStage';
import { Header2Line } from './components/Header2Line';
import { InGameShot } from './components/InGameShot';
import { KineticCaptions } from './components/KineticCaptions';
import { Live3DMapScene } from './components/Live3DMapScene';
import { MapCamera } from './components/MapCamera';
import { SpeedRampGameplayScene } from './components/SpeedRampGameplayScene';
import { ensureV4FontsLoaded, setActiveGamerJobId } from './lib/fonts';
import { FormatV4Props, SceneBeat } from './lib/schema';

const WIPE_FRAMES = 13; // Sharp 0.21s 60fps diagonal tactical wipe
const SLANT_PCT = 18; // Diagonal angle across 1080x1920

const DiagonalWipeScene: React.FC<{
  enableWipe: boolean;
  accentColor: string;
  children: React.ReactNode;
}> = ({ enableWipe, accentColor, children }) => {
  const frame = useCurrentFrame();

  if (!enableWipe || frame >= WIPE_FRAMES) {
    return <AbsoluteFill>{children}</AbsoluteFill>;
  }

  const p = interpolate(frame, [0, WIPE_FRAMES], [0, 100 + SLANT_PCT], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

  const topX = Math.min(100, Math.max(0, p));
  const botX = Math.min(100, Math.max(0, p - SLANT_PCT));
  const clipPath = `polygon(0% 0%, ${topX.toFixed(2)}% 0%, ${botX.toFixed(2)}% 100%, 0% 100%)`;

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath, WebkitClipPath: clipPath }}>{children}</AbsoluteFill>

      {/* Glowing Diagonal Laser Seam */}
      <svg
        width={1080}
        height={1920}
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 9 }}
      >
        <line
          x1={(topX / 100) * 1080}
          y1={0}
          x2={(botX / 100) * 1080}
          y2={1920}
          stroke={accentColor}
          strokeWidth={14}
          opacity={0.42}
        />
        <line
          x1={(topX / 100) * 1080}
          y1={0}
          x2={(botX / 100) * 1080}
          y2={1920}
          stroke="#FFFFFF"
          strokeWidth={4.5}
          opacity={0.95}
        />
      </svg>
    </AbsoluteFill>
  );
};

const RenderBeatContent: React.FC<{
  beat: SceneBeat;
  durationInFrames: number;
  fps: number;
  props: FormatV4Props;
}> = ({ beat, durationInFrames, fps, props }) => {
  if (beat.mode === 'gameplay') {
    return (
      <SpeedRampGameplayScene
        beat={beat}
        durationInFrames={durationInFrames}
        fps={fps}
        enableAnalogGlitchFx={props.enableAnalogGlitchFx}
      />
    );
  }
  if (beat.mode === 'map3d' || (beat.mode === 'finale' && beat.videoSrc)) {
    return (
      <Live3DMapScene
        beat={beat}
        durationInFrames={durationInFrames}
        pins={props.pins}
      />
    );
  }
  if (beat.mode === 'map' || beat.mode === 'finale') {
    return (
      <MapCamera
        beat={beat}
        durationInFrames={durationInFrames}
        overviewMapSrc={props.overviewMapSrc}
        patches={props.patches}
        pins={props.pins}
      />
    );
  }
  return <InGameShot beat={beat} durationInFrames={durationInFrames} fps={fps} />;
};

export const FormatV4: React.FC<FormatV4Props> = (props) => {
  setActiveGamerJobId(props.jobId);
  ensureV4FontsLoaded();
  const { fps, durationInFrames: compFrames } = useVideoConfig();

  return (
    <FullBleedStage
      logoSrc={props.logoSrc}
      websiteDomain={props.websiteDomain}
      showSafeZoneDebug={props.showSafeZoneDebug}
    >
      {props.audioSrc ? <Audio src={staticFile(props.audioSrc)} /> : null}

      {/* Zero-Drift Timestamp-Locked Scene Stack with Sharp Diagonal Wipes */}
      {props.scenes.map((scene, idx) => {
        const startFrame = Math.max(0, Math.round(scene.startSec * fps));
        const nextScene = props.scenes[idx + 1];
        const rawEndFrame = Math.round(scene.endSec * fps);
        // Extend underlying scene by WIPE_FRAMES so incoming diagonal wipe reveals smoothly over live motion
        const overlapPad = nextScene && nextScene.wipeFromPrev !== false ? WIPE_FRAMES : 0;
        const endFrame = Math.min(compFrames, Math.max(startFrame + 1, rawEndFrame + overlapPad));
        const seqDuration = endFrame - startFrame;
        const enableWipe = idx > 0 && scene.wipeFromPrev !== false;

        return (
          <Sequence
            key={scene.id}
            from={startFrame}
            durationInFrames={seqDuration}
            name={scene.id}
          >
            <DiagonalWipeScene enableWipe={enableWipe} accentColor={scene.wipeAccent}>
              <RenderBeatContent
                beat={scene}
                durationInFrames={seqDuration}
                fps={fps}
                props={props}
              />
            </DiagonalWipeScene>
          </Sequence>
        );
      })}

      {/* Top-Center 2-Line Semantic Header + Glowing Reward/Code Pill */}
      <Header2Line headers={props.headers} />

      {/* Safe-Zone Clamped Borderless Anton Kinetic Captions (White + #FF2E7E Active Word) */}
      <KineticCaptions words={props.words} />
    </FullBleedStage>
  );
};
