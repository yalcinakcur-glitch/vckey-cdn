import { continueRender, delayRender, staticFile } from 'remotion';

let fontsLoadedPromise: Promise<void> | null = null;
let activeJobId = 'trial-gamer-short-01';

export function setActiveGamerJobId(jobId?: string): void {
  if (jobId) activeJobId = jobId;
}

export interface GamerFontTheme {
  display: string;
  hud: string;
  hudStyle: 'normal' | 'italic';
  sizeScale: number;
}

export function getActiveGamerFonts(): GamerFontTheme {
  if (activeJobId.includes('short-02')) {
    return {
      display: "'Black Ops One', 'Russo One', sans-serif",
      hud: "'Chakra Petch', 'Russo One', sans-serif",
      hudStyle: 'italic',
      sizeScale: 0.94,
    };
  }
  if (activeJobId.includes('short-03')) {
    return {
      display: "'Teko', 'Russo One', sans-serif",
      hud: "'Russo One', 'Chakra Petch', sans-serif",
      hudStyle: 'normal',
      sizeScale: 1.18,
    };
  }
  return {
    display: "'Russo One', 'Anton', sans-serif",
    hud: "'Chakra Petch', 'Russo One', sans-serif",
    hudStyle: 'italic',
    sizeScale: 0.96,
  };
}

export function ensureV4FontsLoaded(): void {
  if (typeof document === 'undefined') {
    return;
  }
  if (!fontsLoadedPromise) {
    const handle = delayRender('Loading ViceCityKey Frameless Gamer WOFF2 fonts');
    const specs: Array<{ family: string; file: string; weight?: string; style?: string }> = [
      { family: 'Anton', file: 'fonts/Anton-Regular.woff2', weight: '400', style: 'normal' },
      { family: 'Bebas Neue', file: 'fonts/BebasNeue-Regular.woff2', weight: '400', style: 'normal' },
      { family: 'JetBrains Mono', file: 'fonts/JetBrainsMono-ExtraBold.woff2', weight: '800', style: 'normal' },
      { family: 'Russo One', file: 'fonts/RussoOne-Regular.woff2', weight: '400', style: 'normal' },
      { family: 'Chakra Petch', file: 'fonts/ChakraPetch-BoldItalic.woff2', weight: '700', style: 'italic' },
      { family: 'Black Ops One', file: 'fonts/BlackOpsOne-Regular.woff2', weight: '400', style: 'normal' },
      { family: 'Teko', file: 'fonts/Teko-Bold.woff2', weight: '700', style: 'normal' },
    ];

    fontsLoadedPromise = Promise.all(
      specs.map(async (s) => {
        const face = new FontFace(s.family, `url(${staticFile(s.file)}) format('woff2')`, {
          weight: s.weight ?? '400',
          style: s.style ?? 'normal',
          display: 'block',
        });
        const loaded = await face.load();
        document.fonts.add(loaded);
      })
    )
      .then(() => document.fonts.ready.then(() => undefined))
      .then(() => {
        continueRender(handle);
      })
      .catch((err) => {
        continueRender(handle);
        throw err;
      });
  }
}

export const FONT_DISPLAY = "'Russo One', 'Anton', sans-serif";
export const FONT_CONDENSED = "'Chakra Petch', 'Bebas Neue', sans-serif";
export const FONT_MONO = "'Chakra Petch', 'JetBrains Mono', monospace";
