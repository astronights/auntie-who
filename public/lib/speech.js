// Reads text aloud with a voice already on the phone. Used only when one exists.
export function watchVoice(speechLanguages, onChange) {
  const synth = globalThis.speechSynthesis;
  if (!synth || !speechLanguages?.length) return;
  let current = null;
  const update = () => {
    const voices = synth.getVoices();
    const tag = (v) => v.lang.replace('_', '-').toLowerCase();
    let next = null;
    for (const lang of speechLanguages) {
      next ??= voices.find((v) => tag(v).startsWith(lang.toLowerCase())) ?? null;
    }
    if (next?.voiceURI !== current?.voiceURI) { current = next; onChange(next); }
  };
  update();
  synth.addEventListener?.('voiceschanged', update);
}

export function speak(voice, text) {
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang.replace('_', '-');
  u.rate = 0.8;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
