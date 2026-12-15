import { continueRender, delayRender, staticFile } from 'remotion';

let fontsLoadedPromise: Promise<void> | null = null;

export function ensureV4FontsLoaded(): void {
  if (typeof document === 'undefined') {
    return;
  }
  if (!fontsLoadedPromise) {
    const handle = delayRender('Loading ViceCityKey Format v4 WOFF2 fonts');
    const specs: Array<{ family: string; file: string; weight?: string }> = [
      { family: 'Anton', file: 'fonts/Anton-Regular.woff2', weight: '400' },
      { family: 'Bebas Neue', file: 'fonts/BebasNeue-Regular.woff2', weight: '400' },
      { family: 'JetBrains Mono', file: 'fonts/JetBrainsMono-ExtraBold.woff2', weight: '800' },
    ];

    fontsLoadedPromise = Promise.all(
      specs.map(async (s) => {
        const face = new FontFace(s.family, `url(${staticFile(s.file)}) format('woff2')`, {
          weight: s.weight ?? '400',
          style: 'normal',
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

export const FONT_DISPLAY = "'Anton', 'Bebas Neue', sans-serif";
export const FONT_CONDENSED = "'Bebas Neue', 'Anton', sans-serif";
export const FONT_MONO = "'JetBrains Mono', monospace";
