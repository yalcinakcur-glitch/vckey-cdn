export const CANVAS_W = 1080;
export const CANVAS_H = 1920;
export const FPS = 60;

/**
 * Unified Multi-Platform Safe-Zone (TikTok ∩ Instagram Reels ∩ YouTube Shorts)
 * - Strictly symmetric around true canvas center x = 540px (112..968, width = 856px)
 *   so ALL headers, pills, captions, and finale HUD cards sit dead-center on the video
 *   while keeping right 112px (968..1080) clear of Like / Comment / Share / Save buttons!
 * - Left-anchored side widgets (Post-it, PhoneCard, top-left telemetry) use leftRail = 56px
 *   so they hug the left edge without crowding center targets.
 * - Bottom 510px (1410..1920) reserved for @handle, title, caption, audio ticker & Shorts pills.
 */
export const SAFE_ZONE = {
  left: 112,
  right: 968,
  leftRail: 56,
  top: 224,
  bottom: 1410,
  centerX: 540, // Exact mathematical center of 1080px canvas ((112 + 968) / 2 === 540)
  maxWidth: 856, // 968 - 112 (symmetric 112px margins left & right)
  captionTop: 1205,
  captionBottom: 1405,
} as const;

export function stripEmojis(input: string): string {
  return input
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}
