import { VALID_PARTS_OF_SPEECH } from './vocabConstants.js';

const EMPTY_RESULT = {
  phonetic: '',
  audioUs: '',
  audioUk: '',
  suggestedPos: null,
  suggestedExample: '',
};

function normalizeAudioUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  return trimmed;
}

function classifyAccent(url) {
  const lower = url.toLowerCase();
  if (/(?:^|[/_-])us(?:[._-]|$)/.test(lower)) return 'us';
  if (/(?:^|[/_-])(?:uk|gb)(?:[._-]|$)/.test(lower)) return 'uk';
  return 'other';
}

/**
 * Extracts IPA phonetic text, US/UK audio URLs, part of speech, and an example
 * sentence from a Free Dictionary API JSON payload.
 */
export function parseDictionaryResponse(payload) {
  if (!Array.isArray(payload) || payload.length === 0) {
    return { ...EMPTY_RESULT };
  }

  let phonetic = '';
  let audioUs = '';
  let audioUk = '';
  let fallbackAudio = '';
  let suggestedPos = null;
  let suggestedExample = '';

  for (const entry of payload) {
    if (!entry || typeof entry !== 'object') continue;

    if (!phonetic && typeof entry.phonetic === 'string' && entry.phonetic.trim()) {
      phonetic = entry.phonetic.trim();
    }

    if (Array.isArray(entry.phonetics)) {
      for (const item of entry.phonetics) {
        if (!item || typeof item !== 'object') continue;
        if (!phonetic && typeof item.text === 'string' && item.text.trim()) {
          phonetic = item.text.trim();
        }
        const url = normalizeAudioUrl(item.audio);
        if (!url) continue;
        const accent = classifyAccent(url);
        if (accent === 'us' && !audioUs) {
          audioUs = url;
        } else if (accent === 'uk' && !audioUk) {
          audioUk = url;
        } else if (accent === 'other' && !fallbackAudio) {
          fallbackAudio = url;
        }
      }
    }

    if (Array.isArray(entry.meanings)) {
      for (const meaning of entry.meanings) {
        if (!meaning || typeof meaning !== 'object') continue;
        const rawPos =
          typeof meaning.partOfSpeech === 'string'
            ? meaning.partOfSpeech.trim().toLowerCase()
            : '';
        if (!suggestedPos && VALID_PARTS_OF_SPEECH.has(rawPos)) {
          suggestedPos = rawPos;
        }
        if (!suggestedExample && Array.isArray(meaning.definitions)) {
          for (const def of meaning.definitions) {
            if (def && typeof def.example === 'string' && def.example.trim()) {
              suggestedExample = def.example.trim();
              break;
            }
          }
        }
      }
    }
  }

  if (!audioUs && fallbackAudio) {
    audioUs = fallbackAudio;
  }

  return {
    phonetic,
    audioUs,
    audioUk,
    suggestedPos,
    suggestedExample,
  };
}

/**
 * Looks up a word on Free Dictionary API with an AbortController timeout.
 * Never throws; returns a structured object with `ok` and `reason` on failure.
 */
export async function lookupDictionaryEntry(
  rawWord,
  { fetchImpl = globalThis.fetch, timeoutMs = 5000 } = {}
) {
  const cleaned = String(rawWord ?? '').trim();
  if (!cleaned) {
    return { ok: false, ...EMPTY_RESULT, reason: 'empty' };
  }
  if (typeof fetchImpl !== 'function') {
    return { ok: false, ...EMPTY_RESULT, reason: 'network' };
  }

  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleaned)}`;
    const response = await fetchImpl(url, { signal: controller.signal });
    if (!response || !response.ok) {
      return {
        ok: false,
        ...EMPTY_RESULT,
        reason: response?.status === 404 ? 'not_found' : 'network',
      };
    }

    const payload = await response.json();
    if (!Array.isArray(payload) || payload.length === 0) {
      return { ok: false, ...EMPTY_RESULT, reason: 'not_found' };
    }

    return {
      ok: true,
      ...parseDictionaryResponse(payload),
    };
  } catch {
    return { ok: false, ...EMPTY_RESULT, reason: 'network' };
  } finally {
    clearTimeout(timerId);
  }
}
