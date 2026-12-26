import { continueRender, delayRender, staticFile } from 'remotion';

let fontsLoadedPromise: Promise<void> | null = null;

export function ensureV4FontsLoaded(): void {
  if (typeof document === 'undefined') return;
  if (!fontsLoadedPromise) {
    const handle = delayRender('Loading ViceCityKey Documentary WOFF2 fonts');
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
      .then(() => continueRender(handle))
      .catch((err) => {
        continueRender(handle);
        throw err;
      });
  }
}

export const FONT_DISPLAY = "'Black Ops One', 'Russo One', sans-serif";
export const FONT_BRAND = "'Russo One', 'Anton', sans-serif";
export const FONT_CONDENSED = "'Chakra Petch', 'Bebas Neue', sans-serif";
export const FONT_MONO = "'JetBrains Mono', 'Chakra Petch', monospace";
