export const PART_OF_SPEECH_LIST = [
  { value: 'noun', label: 'Danh từ', colorClass: 'pos-noun' },
  { value: 'verb', label: 'Động từ', colorClass: 'pos-verb' },
  { value: 'adjective', label: 'Tính từ', colorClass: 'pos-adj' },
  { value: 'adverb', label: 'Trạng từ', colorClass: 'pos-adv' },
  { value: 'pronoun', label: 'Đại từ', colorClass: 'pos-pron' },
  { value: 'preposition', label: 'Giới từ', colorClass: 'pos-prep' },
  { value: 'conjunction', label: 'Liên từ', colorClass: 'pos-conj' },
  { value: 'interjection', label: 'Thán từ', colorClass: 'pos-interj' },
  { value: 'phrase', label: 'Cụm từ', colorClass: 'pos-phrase' },
];

export const PART_OF_SPEECH_MAP = Object.fromEntries(
  PART_OF_SPEECH_LIST.map((item) => [item.value, item])
);

export const VALID_PARTS_OF_SPEECH = new Set(
  PART_OF_SPEECH_LIST.map((item) => item.value)
);

export const ASSIGNABLE_TOEIC_PARTS = [
  { value: 'part1', label: 'Part 1', subtitle: 'Mô tả tranh', colorClass: 'part-1', hex: 0x6366f1 },
  { value: 'part2', label: 'Part 2', subtitle: 'Hỏi - Đáp', colorClass: 'part-2', hex: 0x3b82f6 },
  { value: 'part3', label: 'Part 3', subtitle: 'Hội thoại ngắn', colorClass: 'part-3', hex: 0x06b6d4 },
  { value: 'part4', label: 'Part 4', subtitle: 'Bài nói ngắn', colorClass: 'part-4', hex: 0x14b8a6 },
  { value: 'part5', label: 'Part 5', subtitle: 'Điền vào câu', colorClass: 'part-5', hex: 0x10b981 },
  { value: 'part6', label: 'Part 6', subtitle: 'Điền đoạn văn', colorClass: 'part-6', hex: 0xf59e0b },
  { value: 'part7', label: 'Part 7', subtitle: 'Đọc hiểu', colorClass: 'part-7', hex: 0x8b5cf6 },
];

export const UNASSIGNED_TOEIC_PART = {
  value: 'unassigned',
  label: 'Chưa phân loại',
  subtitle: 'Từ đã lưu trước đó',
  colorClass: 'part-unassigned',
  hex: 0x64748b,
};

export const ALL_TOEIC_PARTS = [...ASSIGNABLE_TOEIC_PARTS, UNASSIGNED_TOEIC_PART];

export const TOEIC_PART_MAP = Object.fromEntries(
  ALL_TOEIC_PARTS.map((item) => [item.value, item])
);

export const VALID_ASSIGNABLE_TOEIC_PARTS = new Set(
  ASSIGNABLE_TOEIC_PARTS.map((item) => item.value)
);

export const VALID_TOEIC_PARTS = new Set(ALL_TOEIC_PARTS.map((item) => item.value));
