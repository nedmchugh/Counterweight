import { afterEach, describe, expect, it, vi } from 'vitest';
import { hush, speak } from '../../src/narrator/speech';

interface Words {
  text: string;
  volume: number;
  lang: string;
}

describe('reading aloud', () => {
  afterEach(() => vi.unstubAllGlobals());

  function browser(voices: { lang: string; localService: boolean }[]): Words[] {
    const said: Words[] = [];
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        volume = 1;
        lang = '';
        constructor(readonly text: string) {}
      },
    );
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => voices,
      speak: (w: Words) => said.push(w),
      cancel: () => said.splice(0),
    });
    return said;
  }

  it('does nothing where the browser has no voice', () => {
    expect(() => speak('Hello', true, 1)).not.toThrow();
    expect(() => hush()).not.toThrow();
  });

  it('speaks only when asked to, at the chosen volume', () => {
    const said = browser([{ lang: 'en-GB', localService: true }]);
    speak('Quiet', false, 1);
    expect(said).toEqual([]);
    speak('Fire', true, 0.4);
    expect(said).toMatchObject([{ text: 'Fire', volume: 0.4, lang: 'en-GB' }]);
  });

  it('makes do with any voice', () => {
    const said = browser([]);
    speak('Fire', true, 1);
    expect(said[0]!.lang).toBe('en');
  });
});
