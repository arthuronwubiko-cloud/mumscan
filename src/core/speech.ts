const SPEECH_LANG: Record<string, string> = {
  en: 'en-GB',
  es: 'es-ES',
  ja: 'ja-JP',
  zh: 'zh-CN',
  fr: 'fr-FR',
  pt: 'pt-BR',
  ar: 'ar-SA',
};

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

export function stopSpeaking(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function pickSpeechVoice(
  voices: ReadonlyArray<SpeechSynthesisVoice>,
  targetLang: string,
): SpeechSynthesisVoice | undefined {
  if (voices.length === 0) return undefined;
  const norm = targetLang.toLowerCase();
  const base = norm.split('-')[0] ?? 'en';
  const matching = voices.filter(
    (v) => v.lang.toLowerCase() === norm || v.lang.toLowerCase().startsWith(`${base}-`) || v.lang.toLowerCase() === base,
  );
  if (matching.length === 0) return undefined;
  return (
    matching.find((v) => v.lang.toLowerCase() === norm && v.localService) ??
    matching.find((v) => v.lang.toLowerCase() === norm) ??
    matching.find((v) => v.localService) ??
    matching[0]
  );
}

export function speakText(text: string, _lang = 'en', onEnd?: () => void): boolean {
  if (!isSpeechSupported() || !text.trim()) return false;
  try {
    window.speechSynthesis.cancel();
    const targetLang = SPEECH_LANG.en ?? 'en-GB';
    const utter = new window.SpeechSynthesisUtterance(text.slice(0, 1800));
    utter.lang = targetLang;
    const voices = window.speechSynthesis.getVoices?.() ?? [];
    const voice = pickSpeechVoice(voices, targetLang);
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang;
    }
    utter.rate = 0.92;
    utter.onend = () => onEnd?.();
    utter.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}
