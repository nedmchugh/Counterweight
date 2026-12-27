/** Optional reading aloud by the browser's own voice. Everything works without it. */
export function speak(text: string, enabled: boolean, volume: number): void {
  hush();
  if (!enabled || typeof speechSynthesis === 'undefined') return;
  const words = new SpeechSynthesisUtterance(text);
  const voices = speechSynthesis.getVoices();
  const british = voices.find((v) => v.lang === 'en-GB' && v.localService);
  if (british) words.voice = british;
  words.lang = british?.lang ?? 'en';
  words.rate = 0.96;
  words.pitch = 0.85;
  words.volume = volume;
  speechSynthesis.speak(words);
}

export function hush(): void {
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}
