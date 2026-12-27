// Озвучка голосом браузера. Если английского голоса нет, аудирование отключается.
const synth = globalThis.speechSynthesis;

function voice() {
  const list = synth?.getVoices().filter((v) => /^en[-_]/i.test(v.lang)) ?? [];
  return list.find((v) => /en[-_]GB/i.test(v.lang)) ?? list[0];
}

// Список голосов приходит с задержкой, поэтому ждём его до полутора секунд.
export const speechReady = new Promise((resolve) => {
  if (!synth) return resolve(false);
  if (voice()) return resolve(true);
  const done = () => resolve(Boolean(voice()));
  synth.addEventListener?.('voiceschanged', done, { once: true });
  setTimeout(done, 1500);
});

export function say(text, rate = 0.92) {
  if (!synth) return;
  synth.cancel();
  const phrase = new SpeechSynthesisUtterance(text);
  phrase.lang = 'en-GB';
  phrase.rate = rate;
  const chosen = voice();
  if (chosen) phrase.voice = chosen;
  synth.speak(phrase);
}

export const hush = () => synth?.cancel();
