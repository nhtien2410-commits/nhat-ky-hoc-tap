import { getWordDedupKey, normalizeText } from './vocabUtils.js';

const LINE_SEPARATOR_REGEX = /\s+[–—-]\s+|\s*:\s*|\s+[–—-]|[–—-]\s+/;
const PASSAGE_TOKEN_REGEX = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
const ABBREVIATIONS = new Set([
  'mr',
  'mrs',
  'ms',
  'dr',
  'prof',
  'sr',
  'jr',
  'inc',
  'ltd',
  'corp',
  'co',
  'dept',
  'st',
  'no',
  'vs',
  'etc',
  'e.g',
  'i.e',
  'a.m',
  'p.m',
]);

function getTokenBeforeDot(text, dotIndex) {
  let start = dotIndex;
  while (start > 0 && /[A-Za-z.]/.test(text[start - 1])) {
    start -= 1;
  }
  return text.slice(start, dotIndex).replace(/^\.+/, '').toLowerCase();
}

function splitParagraphIntoSentences(paragraph) {
  const sentences = [];
  const terminatorRegex = /([.!?]+)(["'”’)\]]*)(?=\s+|$)/g;
  let sentenceStart = 0;
  let match = terminatorRegex.exec(paragraph);

  while (match !== null) {
    const punct = match[1];
    const closing = match[2];
    const endIndex = match.index + punct.length + closing.length;

    if (punct === '.') {
      const prevToken = getTokenBeforeDot(paragraph, match.index);
      if (ABBREVIATIONS.has(prevToken)) {
        match = terminatorRegex.exec(paragraph);
        continue;
      }
    }

    const chunk = paragraph.slice(sentenceStart, endIndex).trim();
    if (chunk) {
      sentences.push(chunk);
    }
    sentenceStart = endIndex;
    match = terminatorRegex.exec(paragraph);
  }

  const tail = paragraph.slice(sentenceStart).trim();
  if (tail) {
    sentences.push(tail);
  }

  return sentences;
}

/**
 * Splits a single non-tab line into word, meaning, and optional example.
 * Supports `word - meaning`, `word – meaning`, `word: meaning`, and trailing `| example`
 * without splitting hyphenated compound words such as `co-worker` or `non-refundable`.
 */
function parseDelimitedLine(trimmed) {
  let mainPart = trimmed;
  let example = '';

  const pipeIdx = trimmed.indexOf('|');
  if (pipeIdx !== -1) {
    mainPart = trimmed.slice(0, pipeIdx).trim();
    example = trimmed.slice(pipeIdx + 1).trim();
  }

  if (!mainPart) return null;

  const match = LINE_SEPARATOR_REGEX.exec(mainPart);
  if (!match) return null;

  const word = mainPart.slice(0, match.index).trim();
  const meaning = mainPart.slice(match.index + match[0].length).trim();

  if (!word || !meaning) return null;
  return { word, meaning, example };
}

/**
 * Recomputes duplicate flags (`existing` / `in-batch`) for bulk entries after
 * edits to per-row `partOfSpeech` or row selection checkboxes.
 */
export function recomputeBulkDuplicates(entries, existingWords = []) {
  const existingKeys = new Set();
  for (const item of existingWords || []) {
    if (!item || !item.word) continue;
    existingKeys.add(getWordDedupKey(item.word, item.partOfSpeech));
  }

  const seenBatchKeys = new Set();

  return (entries || []).map((entry) => {
    const key = getWordDedupKey(entry.word, entry.partOfSpeech);
    if (existingKeys.has(key)) {
      return {
        ...entry,
        isDuplicate: true,
        duplicateReason: 'existing',
      };
    }
    if (seenBatchKeys.has(key)) {
      return {
        ...entry,
        isDuplicate: true,
        duplicateReason: 'in-batch',
      };
    }
    if (entry.selected !== false) {
      seenBatchKeys.add(key);
    }
    return {
      ...entry,
      isDuplicate: false,
      duplicateReason: null,
    };
  });
}

/**
 * Parses pasted bulk vocabulary text (tab-separated Excel/Sheets or `-` / `–` / `:` lines)
 * with optional example sentences, flagging existing and in-batch duplicates plus invalid lines.
 */
export function parseBulkVocabInput(
  rawText,
  { defaultPos = 'noun', defaultPart = 'part5', existingWords = [] } = {}
) {
  const normalizedRaw = String(rawText ?? '').replace(/\r\n?/g, '\n');
  if (!normalizedRaw.trim()) {
    return { entries: [], invalidLines: [] };
  }

  const safePos = defaultPos || 'noun';
  const safePart = defaultPart || 'part5';
  const lines = normalizedRaw.split('\n');
  const parsedEntries = [];
  const invalidLines = [];

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const lineNumber = i + 1;
    let parsed = null;

    if (rawLine.includes('\t')) {
      const cols = rawLine.split('\t');
      const word = String(cols[0] ?? '').trim();
      const meaning = String(cols[1] ?? '').trim();
      const example = cols.slice(2).join(' ').trim();
      if (word && meaning) {
        parsed = { word, meaning, example };
      }
    } else {
      parsed = parseDelimitedLine(trimmed);
    }

    if (!parsed) {
      invalidLines.push({ lineNumber, raw: trimmed });
      continue;
    }

    parsedEntries.push({
      lineNumber,
      word: parsed.word,
      meaning: parsed.meaning,
      example: parsed.example,
      partOfSpeech: safePos,
      part: safePart,
      isDuplicate: false,
      duplicateReason: null,
    });
  }

  const entries = recomputeBulkDuplicates(parsedEntries, existingWords);
  return { entries, invalidLines };
}

/**
 * Splits a reading passage or email into sentences and annotates each English
 * word token with any matching saved vocabulary entries (case-insensitive, any POS).
 */
export function tokenizePassageWithVocab(passageText, savedWords = []) {
  const normalizedPassage = String(passageText ?? '').replace(/\r\n?/g, '\n');
  if (!normalizedPassage.trim()) return [];

  const vocabMap = new Map();
  for (const item of savedWords || []) {
    if (!item || !item.word) continue;
    const key = normalizeText(item.word);
    if (!key) continue;
    const bucket = vocabMap.get(key);
    if (bucket) {
      bucket.push(item);
    } else {
      vocabMap.set(key, [item]);
    }
  }

  const paragraphs = normalizedPassage.split(/\n+/);
  const sentences = [];
  let sentenceIndex = 0;

  for (const paragraph of paragraphs) {
    const trimmedPara = paragraph.trim();
    if (!trimmedPara) continue;

    const chunks = splitParagraphIntoSentences(trimmedPara);
    for (const chunk of chunks) {
      const sentenceText = chunk.trim();
      if (!sentenceText) continue;

      const tokens = [];
      let cursor = 0;
      PASSAGE_TOKEN_REGEX.lastIndex = 0;
      let match = PASSAGE_TOKEN_REGEX.exec(sentenceText);

      while (match !== null) {
        if (match.index > cursor) {
          tokens.push({
            text: sentenceText.slice(cursor, match.index),
            isWord: false,
            normalized: '',
            matches: [],
          });
        }

        const wordText = match[0];
        const normalized = normalizeText(wordText);
        tokens.push({
          text: wordText,
          isWord: true,
          normalized,
          matches: vocabMap.get(normalized) || [],
        });

        cursor = match.index + wordText.length;
        match = PASSAGE_TOKEN_REGEX.exec(sentenceText);
      }

      if (cursor < sentenceText.length) {
        tokens.push({
          text: sentenceText.slice(cursor),
          isWord: false,
          normalized: '',
          matches: [],
        });
      }

      sentences.push({
        id: `sent_${sentenceIndex}`,
        text: sentenceText,
        tokens,
      });
      sentenceIndex += 1;
    }
  }

  return sentences;
}
