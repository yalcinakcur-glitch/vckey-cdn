export type SemanticTone = 'hook' | 'reward' | 'clue' | 'warning';

export interface TonePalette {
  line2: string;
  glow: string;
  glowSoft: string;
  pillBorder: string;
  pillBg: string;
  pillText: string;
}

export const TONE_PALETTES: Record<SemanticTone, TonePalette> = {
  hook: {
    line2: '#FACC15', // Rockstar Tactical Yellow
    glow: 'rgba(250, 204, 21, 0.72)',
    glowSoft: 'rgba(250, 204, 21, 0.28)',
    pillBorder: '#FACC15',
    pillBg: 'rgba(24, 20, 6, 0.76)',
    pillText: '#FEF08A',
  },
  reward: {
    line2: '#10B981', // Emerald Money Green
    glow: 'rgba(16, 185, 129, 0.78)',
    glowSoft: 'rgba(16, 185, 129, 0.30)',
    pillBorder: '#34D399',
    pillBg: 'rgba(6, 26, 19, 0.78)',
    pillText: '#6EE7B7',
  },
  clue: {
    line2: '#22D3EE', // Electric Tactical Cyan
    glow: 'rgba(34, 211, 238, 0.78)',
    glowSoft: 'rgba(34, 211, 238, 0.30)',
    pillBorder: '#38BDF8',
    pillBg: 'rgba(6, 22, 31, 0.78)',
    pillText: '#A5F3FC',
  },
  warning: {
    line2: '#EF4444', // High-Alert Red
    glow: 'rgba(239, 68, 68, 0.82)',
    glowSoft: 'rgba(239, 68, 68, 0.32)',
    pillBorder: '#F87171',
    pillBg: 'rgba(32, 8, 10, 0.80)',
    pillText: '#FECACA',
  },
};

export const NEON_PINK = '#FF2E7E';
export const NEON_CYAN = '#22D3EE';
export const NEON_EMERALD = '#10B981';
export const POSTIT_YELLOW = '#FDE047';
