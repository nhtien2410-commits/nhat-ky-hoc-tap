import { normalizeText } from './vocabUtils.js';

const MAX_WORDS = 6;
const MAX_NOTES = 4;
const MAX_TASKS = 4;

function foldVietnamese(value) {
  return normalizeText(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function buildQuickActions(dueCount) {
  const safeDue = Number.isFinite(dueCount) && dueCount > 0 ? Math.floor(dueCount) : 0;

  return [
    {
      id: 'quick_add_word',
      label: 'Thêm từ mới nhanh',
      subtitle: 'Lưu ngay vào Sổ Từ Vựng không cần rời tab',
      keywords: ['them tu', 'tao tu', 'tu moi', 'add word', 'quick add', 'vocab', 'tu vung'],
    },
    {
      id: 'srs_review',
      label: safeDue > 0 ? `Ôn SRS hôm nay (${safeDue} từ đến hạn)` : 'Ôn SRS hôm nay',
      subtitle:
        safeDue > 0
          ? 'Mở ngay bài ôn Thời điểm vàng'
          : 'Mở chế độ luyện tập từ vựng TOEIC',
      keywords: ['on srs', 'srs', 'thoi diem vang', 'on tap', 'review', 'quiz', 'luyen tap'],
    },
    {
      id: 'open_pomodoro',
      label: 'Mở Pomodoro tập trung',
      subtitle: 'Bắt đầu hoặc quản lý đồng hồ đếm ngược',
      keywords: ['pomodoro', 'tap trung', 'dem nguoc', 'timer', 'focus', 'dong ho'],
    },
    {
      id: 'tab_diary',
      label: 'Chuyển sang Nhật Ký',
      subtitle: 'Theo dõi thói quen & lịch học mỗi ngày',
      keywords: ['nhat ky', 'diary', 'lich', 'thoi quen', 'tab'],
    },
    {
      id: 'tab_vocab',
      label: 'Chuyển sang Sổ Từ Vựng',
      subtitle: 'Quản lý kho từ TOEIC Part 1–7 & ghi chú',
      keywords: ['so tu vung', 'tu vung', 'vocab', 'toeic', 'tab'],
    },
    {
      id: 'tab_tasks',
      label: 'Chuyển sang Giao Việc Nhóm',
      subtitle: 'Xem & theo dõi nhiệm vụ nhóm của bạn',
      keywords: ['giao viec', 'nhom', 'cong viec', 'tasks', 'task', 'tab'],
    },
    {
      id: 'toggle_theme',
      label: 'Đổi giao diện Sáng / Tối',
      subtitle: 'Chuyển đổi nhanh giữa nền sáng và nền tối',
      keywords: ['sang', 'toi', 'sang toi', 'theme', 'dark', 'light', 'giao dien', 'doi nen'],
    },
  ];
}

function scoreAction(action, normQuery, foldedQuery) {
  const normLabel = normalizeText(action.label);
  const foldedLabel = foldVietnamese(action.label);
  const foldedSubtitle = foldVietnamese(action.subtitle);

  if (normLabel.startsWith(normQuery)) return 0;
  if (normLabel.includes(normQuery)) return 1;
  if (foldedLabel.startsWith(foldedQuery)) return 2;
  if (foldedLabel.includes(foldedQuery)) return 3;
  if (action.keywords.some((kw) => kw.includes(foldedQuery))) return 4;
  if (foldedSubtitle.includes(foldedQuery)) return 5;
  return -1;
}

function scoreWord(wordItem, normQuery, foldedQuery) {
  const normWord = normalizeText(wordItem.word);
  const normMeaning = normalizeText(wordItem.meaning);
  const normExample = normalizeText(wordItem.example);
  const normPhonetic = normalizeText(wordItem.phonetic);

  if (normWord === normQuery) return 0;
  if (normWord.startsWith(normQuery)) return 1;
  if (normWord.includes(normQuery)) return 2;
  if (normMeaning.startsWith(normQuery)) return 3;
  if (normMeaning.includes(normQuery)) return 4;
  if (normExample.includes(normQuery) || (normPhonetic && normPhonetic.includes(normQuery))) return 5;

  const foldedWord = foldVietnamese(wordItem.word);
  const foldedMeaning = foldVietnamese(wordItem.meaning);
  const foldedExample = foldVietnamese(wordItem.example);

  if (foldedWord === foldedQuery) return 6;
  if (foldedWord.startsWith(foldedQuery)) return 7;
  if (foldedWord.includes(foldedQuery)) return 8;
  if (foldedMeaning.includes(foldedQuery)) return 9;
  if (foldedExample.includes(foldedQuery)) return 10;
  return -1;
}

function scoreNote(note, normQuery, foldedQuery) {
  const normTitle = normalizeText(note.title);
  const normContent = normalizeText(note.content);

  if (normTitle.startsWith(normQuery)) return 0;
  if (normTitle.includes(normQuery)) return 1;
  if (normContent.includes(normQuery)) return 2;

  const foldedTitle = foldVietnamese(note.title);
  const foldedContent = foldVietnamese(note.content);

  if (foldedTitle.includes(foldedQuery)) return 3;
  if (foldedContent.includes(foldedQuery)) return 4;
  return -1;
}

function scoreTask(task, normQuery, foldedQuery) {
  const normTitle = normalizeText(task.title);
  const normDesc = normalizeText(task.description);

  if (normTitle.startsWith(normQuery)) return 0;
  if (normTitle.includes(normQuery)) return 1;
  if (normDesc.includes(normQuery)) return 2;

  const foldedTitle = foldVietnamese(task.title);
  const foldedDesc = foldVietnamese(task.description);

  if (foldedTitle.includes(foldedQuery)) return 3;
  if (foldedDesc.includes(foldedQuery)) return 4;
  return -1;
}

/**
 * Searches and ranks actions, vocabulary words, notes, and group tasks
 * for the global Ctrl+K command palette.
 */
export function searchCommandPalette(
  query,
  { words = [], notes = [], tasks = [], dueCount = 0 } = {}
) {
  const safeWords = Array.isArray(words) ? words.filter(Boolean) : [];
  const safeNotes = Array.isArray(notes) ? notes.filter(Boolean) : [];
  const safeTasks = Array.isArray(tasks) ? tasks.filter(Boolean) : [];
  const actions = buildQuickActions(dueCount);

  const normQuery = normalizeText(query);
  if (!normQuery) {
    return {
      actions,
      words: [...safeWords]
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        .slice(0, MAX_WORDS),
      notes: [...safeNotes]
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
        .slice(0, MAX_NOTES),
      tasks: [...safeTasks]
        .sort((a, b) => {
          const da = a.dueDate || '9999-99-99';
          const db = b.dueDate || '9999-99-99';
          if (da !== db) return da.localeCompare(db);
          return (b.updatedAt || 0) - (a.updatedAt || 0);
        })
        .slice(0, MAX_TASKS),
    };
  }

  const foldedQuery = foldVietnamese(query);

  const matchedActions = actions
    .map((item) => ({ item, score: scoreAction(item, normQuery, foldedQuery) }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => a.score - b.score)
    .map((entry) => entry.item);

  const matchedWords = safeWords
    .map((item) => ({
      item,
      score: scoreWord(item, normQuery, foldedQuery),
      length: normalizeText(item.word).length,
    }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      if (a.length !== b.length) return a.length - b.length;
      return (b.item.createdAt || 0) - (a.item.createdAt || 0);
    })
    .slice(0, MAX_WORDS)
    .map((entry) => entry.item);

  const matchedNotes = safeNotes
    .map((item) => ({ item, score: scoreNote(item, normQuery, foldedQuery) }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return (b.item.updatedAt || 0) - (a.item.updatedAt || 0);
    })
    .slice(0, MAX_NOTES)
    .map((entry) => entry.item);

  const matchedTasks = safeTasks
    .map((item) => ({ item, score: scoreTask(item, normQuery, foldedQuery) }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      const da = a.item.dueDate || '9999-99-99';
      const db = b.item.dueDate || '9999-99-99';
      if (da !== db) return da.localeCompare(db);
      return (b.item.updatedAt || 0) - (a.item.updatedAt || 0);
    })
    .slice(0, MAX_TASKS)
    .map((entry) => entry.item);

  return {
    actions: matchedActions,
    words: matchedWords,
    notes: matchedNotes,
    tasks: matchedTasks,
  };
}
