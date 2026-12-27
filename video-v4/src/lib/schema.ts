import { z } from 'zod';

export const SemanticToneSchema = z.enum(['hook', 'reward', 'clue', 'warning']);

export const WordTimingSchema = z.object({
  text: z.string(),
  startMs: z.number(),
  endMs: z.number(),
});

export const HeaderCueSchema = z.object({
  startSec: z.number(),
  endSec: z.number(),
  line1: z.string(),
  line2: z.string(),
  tone: SemanticToneSchema,
  pillText: z.string().optional(),
  pillTone: SemanticToneSchema.optional(),
});

export const ShotCropSchema = z.object({
  top: z.number().default(0),
  bottom: z.number().default(1),
  left: z.number().default(0),
  right: z.number().default(1),
});

export const ClueCircleSchema = z.object({
  cx: z.number(),
  cy: z.number(),
  r: z.number(),
  rx: z.number().optional(),
  ry: z.number().optional(),
  label: z.string().optional(),
  delaySec: z.number().default(0.25),
  holdSec: z.number().default(1.55),
  endCx: z.number().optional(),
  endCy: z.number().optional(),
});

export const PostItSpecSchema = z.object({
  heading: z.string(),
  lines: z.array(z.string()),
  rotateDeg: z.number().default(-5.5),
  side: z.enum(['left', 'center-left', 'right']).default('left'),
  vertical: z.enum(['upper', 'lower']).default('lower'),
  delaySec: z.number().default(0.45),
});

export const PhoneCardSpecSchema = z.object({
  appTitle: z.string().default('WAiNK • GPS PIN'),
  pinTitle: z.string().optional(),
  regionLabel: z.string().optional(),
  coordsLabel: z.string().optional(),
  statusBadge: z.string().default('VERIFIED FREE SPAWN'),
  accentColor: z.string().optional(),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  accent: z.string().optional(),
  delaySec: z.number().default(0.35),
});

export const MapPatchMetaSchema = z.object({
  id: z.string(),
  src: z.string(), // relative to public/
  u0: z.number(),
  u1: z.number(),
  v0: z.number(),
  v1: z.number(),
  pxPerU: z.number().optional(),
});

export const PinPointSchema = z.object({
  id: z.string(),
  label: z.string(),
  u: z.number(),
  v: z.number(),
  badge: z.string().optional(),
  shotSrc: z.string().optional(),
});

export const SpeedRampPhaseSchema = z.object({
  startProgress: z.number(),
  endProgress: z.number(),
  speed: z.number(),
  label: z.string().optional(),
});

export const VideoHeroRectSchema = z.object({
  left: z.number(),
  top: z.number(),
  width: z.number(),
  height: z.number(),
});

export const CtaCardSpecSchema = z.object({
  headline: z.string().default('SUBSCRIBE + SAVE & SHARE'),
  subline: z.string().default('ALL EASTER EGG PINS & 100% COMPLETION TRACKER'),
  domain: z.string().default('VICECITYKEY.COM • 16K 3D MAP'),
});

export const SceneBeatSchema = z.object({
  id: z.string(),
  mode: z.enum(['shot', 'map', 'gameplay', 'map3d', 'finale']),
  startSec: z.number(),
  endSec: z.number(),
  wipeFromPrev: z.boolean().default(true),
  wipeAccent: z.string().default('#FF2E7E'),

  // Format v5 Video & 3D Clean-Feed Studio fields
  videoSrc: z.string().optional(),
  videoHeroRect: VideoHeroRectSchema.optional(),
  speedRampPhases: z.array(SpeedRampPhaseSchema).optional(),
  speedBadge: z.string().optional(),
  studioUrl: z.string().optional(),
  pinScreenTrack: z.array(z.tuple([z.number(), z.number()])).optional(),
  ctaCard: CtaCardSpecSchema.optional(),
  finaleCtaCard: CtaCardSpecSchema.optional(),
  chapterLabel: z.string().optional(),

  // Shot mode fields
  shotSrc: z.string().optional(),
  shotBgSrc: z.string().optional(),
  shotSrcW: z.number().default(1920),
  shotSrcH: z.number().default(1920),
  shotCrop: ShotCropSchema.optional(),
  focusX: z.number().default(0.5),
  focusY: z.number().default(0.5),
  zoomStart: z.number().default(1.0),
  zoomEnd: z.number().default(1.07),
  clueCircle: ClueCircleSchema.optional(),
  postIt: PostItSpecSchema.optional(),
  phoneCard: PhoneCardSpecSchema.optional(),

  // Map & Finale mode fields
  camStartU: z.number().optional(),
  camStartV: z.number().optional(),
  camEndU: z.number().optional(),
  camEndV: z.number().optional(),
  spanStartU: z.number().optional(),
  spanEndU: z.number().optional(),
  pitchStartDeg: z.number().default(34),
  pitchEndDeg: z.number().default(43),
  activePinId: z.string().optional(),
  previewShotSrc: z.string().optional(),
  routeWaypoints: z.array(z.tuple([z.number(), z.number()])).optional(),
  routeColor: z.string().default('#FF2E7E'),
  mapLabelPill: z.string().optional(),

  // Finale HUD
  unlockedTitle: z.string().optional(),
  unlockedSubtitle: z.string().optional(),
  unlockedCta: z.string().optional(),
});

export const FormatV4PropsSchema = z.object({
  jobId: z.string(),
  durationSec: z.number(),
  audioSrc: z.string(),
  logoSrc: z.string().default('brand/vckey-key-logo.png'),
  websiteDomain: z.string().default('VICECITYKEY.COM'),
  overviewMapSrc: z.string().default(''),
  patches: z.array(MapPatchMetaSchema).default([]),
  pins: z.array(PinPointSchema),
  scenes: z.array(SceneBeatSchema),
  headers: z.array(HeaderCueSchema),
  words: z.array(WordTimingSchema),
  enableAnalogGlitchFx: z.boolean().default(false),
  showSafeZoneDebug: z.boolean().default(false),
});

export type FormatV4Props = z.infer<typeof FormatV4PropsSchema>;
export type SceneBeat = z.infer<typeof SceneBeatSchema>;
export type HeaderCue = z.infer<typeof HeaderCueSchema>;
export type WordTiming = z.infer<typeof WordTimingSchema>;
export type ClueCircleSpec = z.infer<typeof ClueCircleSchema>;
export type PostItSpec = z.infer<typeof PostItSpecSchema>;
export type PhoneCardSpec = z.infer<typeof PhoneCardSchemaAlias>;
export type MapPatchMeta = z.infer<typeof MapPatchMetaSchema>;
export type PinPoint = z.infer<typeof PinPointSchema>;
export type SpeedRampPhase = z.infer<typeof SpeedRampPhaseSchema>;
export type VideoHeroRect = z.infer<typeof VideoHeroRectSchema>;
export type CtaCardSpec = z.infer<typeof CtaCardSpecSchema>;
const PhoneCardSchemaAlias = PhoneCardSpecSchema;
