/**
 * Lightweight Event Bus & Cute Vietnamese Message Generator for the Cursor Cat Pet
 */

const listeners = new Set();

const WORD_ADDED_LINES = [
  (w) => `Meow~ Đã bỏ túi thêm "${w}" rồi nha!`,
  (w) => `Giỏi quá đi mất! Meo lưu "${w}" rồi nè~`,
  (w) => `Purr~ "${w}" xịn xò quá chủ nhân ơi!`,
  (w) => `Meo meo! "${w}" đã vào sổ, học tiếp thôi~`,
  (w) => `Thêm "${w}" là gần 990 TOEIC hơn rồi meo~`,
  (w) => `Tuyệt cú mèo! Đã nhớ "${w}" giúp bạn rồi nè~`,
];

const QUIZ_CORRECT_LINES = [
  'Meow! Chuẩn không cần chỉnh luôn~',
  'Đỉnh cú mèo! Trả lời siêu nhanh!',
  'Purr~ Quá giỏi luôn chủ nhân ơi!',
  'Chính xác! Tặng bạn 10 điểm dễ thương~',
];

const QUIZ_WRONG_LINES = [
  'Meo thương~ Ghi nhớ từ này lần sau ăn chắc nhé!',
  'Không sao đâu meo~ Sai 1 lần nhớ cả đời!',
  'Cố lên nha! Meo ở cạnh ôn cùng bạn nè~',
];

const WELCOME_LINES = [
  'Meow~ Chào bạn! Hôm nay cùng học vài từ mới nha!',
  'Purr~ Meo đã sẵn sàng đồng hành cùng bạn rồi nè!',
];

const DAY_COMPLETE_LINES = [
  'Meow~ Hoàn thành đủ 3 mục hôm nay, siêu đỉnh luôn!',
];

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export function buildCatMessage(type, detail = {}) {
  if (detail.message) return detail.message;
  switch (type) {
    case 'word_added': {
      const fn = pickRandom(WORD_ADDED_LINES);
      return fn(detail.word || 'từ mới');
    }
    case 'quiz_correct':
      return pickRandom(QUIZ_CORRECT_LINES);
    case 'quiz_wrong':
      return pickRandom(QUIZ_WRONG_LINES);
    case 'day_complete':
      return pickRandom(DAY_COMPLETE_LINES);
    case 'welcome':
      return pickRandom(WELCOME_LINES);
    case 'srs_due': {
      const count = Number(detail.count) || 0;
      return `Meow~ Có ${count} từ sắp quên rồi, ôn 2 phút với Meo nha!`;
    }
    default:
      return 'Meow~ Cố lên nha!';
  }
}

export function emitCatPet(type, detail = {}) {
  const payload = {
    type,
    message: buildCatMessage(type, detail),
    mood:
      type === 'quiz_wrong'
        ? 'encourage'
        : type === 'welcome' || type === 'srs_due'
          ? 'wave'
          : 'happy',
    timestamp: Date.now(),
  };
  listeners.forEach((cb) => {
    try {
      cb(payload);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribeCatPet(callback) {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}
