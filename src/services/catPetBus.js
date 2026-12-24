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

const POMODORO_START_LINES = [
  (label) =>
    label
      ? `Meow~ Đeo kính học thôi! Tập trung "${label}" nhé!`
      : 'Meow~ Đeo kính học thôi! Tập trung hết mình nào!',
  (label) =>
    label
      ? `Purr~ Bắt đầu phiên "${label}" cùng Meo nha!`
      : 'Purr~ Meo bật chế độ tập trung rồi nè! Giữ nhịp nhé~',
];

const POMODORO_STOP_LINES = [
  'Meow~ Tạm nghỉ một chút nha, sẵn sàng lại bấm Meo nhé!',
  'Đã tháo kính nghỉ mắt rồi meo~ Hít thở sâu nhé!',
];

const POMODORO_COMPLETE_LINES = [
  (m) =>
    m > 0
      ? `Meow đỉnh quá! Hoàn thành ${m} phút tập trung rồi nè!`
      : 'Meow đỉnh quá! Hoàn thành trọn phiên tập trung rồi nè!',
  (m) =>
    m > 0
      ? `Purr~ ${m} phút siêu chất lượng! Uống ngụm nước nghỉ nhé!`
      : 'Purr~ Phiên học siêu chất lượng! Uống ngụm nước nghỉ nhé!',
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
    case 'pomodoro_start': {
      const fn = pickRandom(POMODORO_START_LINES);
      return fn(detail.targetLabel || '');
    }
    case 'pomodoro_stop':
      return pickRandom(POMODORO_STOP_LINES);
    case 'pomodoro_complete': {
      const fn = pickRandom(POMODORO_COMPLETE_LINES);
      return fn(Number(detail.minutes) || 0);
    }
    default:
      return 'Meow~ Cố lên nha!';
  }
}

export function emitCatPet(type, detail = {}) {
  let mood = 'happy';
  if (type === 'quiz_wrong' || type === 'pomodoro_stop') {
    mood = 'encourage';
  } else if (type === 'welcome' || type === 'srs_due') {
    mood = 'wave';
  } else if (type === 'pomodoro_start') {
    mood = 'focus';
  }

  const payload = {
    type,
    message: buildCatMessage(type, detail),
    mood,
    timestamp: Date.now(),
  };

  if (type === 'pomodoro_start') {
    payload.focusActive = true;
  } else if (type === 'pomodoro_stop' || type === 'pomodoro_complete') {
    payload.focusActive = false;
  } else if (typeof detail.focusActive === 'boolean') {
    payload.focusActive = detail.focusActive;
  }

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
