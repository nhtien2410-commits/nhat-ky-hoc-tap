let activeAudio = null;
let playbackToken = 0;

function clampSpeechRate(rate) {
  if (typeof rate === 'number' && Number.isFinite(rate) && rate > 0) {
    return Math.min(2, Math.max(0.5, rate));
  }
  return 1;
}

export function stopSpeech() {
  playbackToken += 1;
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // Ignore audio cleanup errors
    }
    activeAudio = null;
  }

  const synth = globalThis.speechSynthesis;
  if (synth && typeof synth.cancel === 'function') {
    try {
      synth.cancel();
    } catch {
      // Ignore speechSynthesis cleanup errors
    }
  }
}

function pickEnglishVoice(synth, targetLang) {
  if (typeof synth.getVoices !== 'function') return null;
  const voices = synth.getVoices();
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const exact = targetLang.toLowerCase();
  return (
    voices.find((v) => typeof v.lang === 'string' && v.lang.toLowerCase() === exact) ||
    voices.find((v) => typeof v.lang === 'string' && v.lang.toLowerCase().startsWith(exact)) ||
    voices.find((v) => typeof v.lang === 'string' && v.lang.toLowerCase().startsWith('en')) ||
    null
  );
}

/**
 * Plays pronunciation audio from URL when available, falling back to browser Web Speech API.
 * Only intended to run on explicit user click or Dictation mode.
 */
export async function speakWord(text, { accent = 'us', audioUrl = '', rate = 1 } = {}) {
  stopSpeech();
  const myToken = playbackToken;

  const safeRate = clampSpeechRate(rate);
  const cleanUrl = typeof audioUrl === 'string' ? audioUrl.trim() : '';

  if (cleanUrl && typeof Audio === 'function') {
    const audio = new Audio(cleanUrl);
    try {
      audio.playbackRate = safeRate;
      activeAudio = audio;
      const clearIfActive = () => {
        if (activeAudio === audio) activeAudio = null;
      };
      if (typeof audio.addEventListener === 'function') {
        audio.addEventListener('ended', clearIfActive, { once: true });
        audio.addEventListener('error', clearIfActive, { once: true });
      }
      await audio.play();
      if (myToken !== playbackToken) {
        if (activeAudio === audio) activeAudio = null;
        return 'unsupported';
      }
      return 'audio';
    } catch {
      if (activeAudio === audio) {
        activeAudio = null;
      }
      if (myToken !== playbackToken) {
        return 'unsupported';
      }
      // Fall through to Web Speech API fallback
    }
  }

  const cleanedText = String(text ?? '').trim();
  const synth = globalThis.speechSynthesis;
  const UtteranceCtor =
    globalThis.SpeechSynthesisUtterance || globalThis.window?.SpeechSynthesisUtterance;

  if (!cleanedText || !synth || typeof synth.speak !== 'function' || typeof UtteranceCtor !== 'function') {
    return 'unsupported';
  }

  try {
    const targetLang = accent === 'uk' ? 'en-GB' : 'en-US';
    const utterance = new UtteranceCtor(cleanedText);
    utterance.lang = targetLang;
    utterance.rate = safeRate;
    const voice = pickEnglishVoice(synth, targetLang);
    if (voice) {
      utterance.voice = voice;
    }
    synth.speak(utterance);
    return 'tts';
  } catch {
    return 'unsupported';
  }
}
