import React, { useMemo } from 'react';
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  ListTodo,
  Timer,
} from 'lucide-react';
import { create3DTiltHandlers } from '../hooks/use3DTilt';

function TodaySummaryStrip({
  dueVocabCount = 0,
  todayTasksCount = 0,
  overdueTasksCount = 0,
  todayFocusMinutes = 0,
  todayEnglishDone = false,
  onGoSrsReview,
  onGoTasks,
  onOpenPomodoro,
}) {
  const tiltHandlers = useMemo(() => create3DTiltHandlers(5), []);

  const hasOverdue = overdueTasksCount > 0;
  const hasDueVocab = dueVocabCount > 0;

  return (
    <section className="today-strip-grid" aria-label="Tổng quan hôm nay">
      {/* 1. SRS Vocab Due Review */}
      <button
        type="button"
        className="today-strip-card glass-panel pressable tilt-3d is-vocab"
        onClick={onGoSrsReview}
        {...tiltHandlers}
      >
        <div className="today-strip-icon is-vocab" aria-hidden="true">
          <Brain size={21} strokeWidth={2.3} />
        </div>
        <div className="today-strip-body">
          <div className="today-strip-top-row">
            <span className="today-strip-title">Từ sắp quên hôm nay</span>
            {todayEnglishDone && (
              <span className="today-strip-pill is-done">
                <CheckCircle2 size={12} aria-hidden="true" />
                <span>Đã tích Anh</span>
              </span>
            )}
          </div>
          <div className="today-strip-metric-row">
            <span className="today-strip-value">{dueVocabCount} từ</span>
            <ArrowRight size={15} className="today-strip-arrow" aria-hidden="true" />
          </div>
          <span className={`today-strip-sub ${hasDueVocab ? 'is-vocab' : 'is-done'}`}>
            {hasDueVocab
              ? 'Bấm để ôn theo thời điểm vàng SRS'
              : 'Tuyệt vời! Bạn đã ôn hết từ đến hạn'}
          </span>
        </div>
      </button>

      {/* 2. Group Tasks Today & Overdue */}
      <button
        type="button"
        className={`today-strip-card glass-panel pressable tilt-3d is-tasks ${
          hasOverdue ? 'has-overdue' : ''
        }`}
        onClick={onGoTasks}
        {...tiltHandlers}
      >
        <div
          className={`today-strip-icon ${hasOverdue ? 'is-overdue' : 'is-tasks'}`}
          aria-hidden="true"
        >
          <ListTodo size={21} strokeWidth={2.3} />
        </div>
        <div className="today-strip-body">
          <div className="today-strip-top-row">
            <span className="today-strip-title">Việc nhóm cần xử lý</span>
            {hasOverdue && (
              <span className="today-strip-pill is-overdue">
                {overdueTasksCount} quá hạn
              </span>
            )}
          </div>
          <div className="today-strip-metric-row">
            <span className="today-strip-value">{todayTasksCount} hôm nay</span>
            <ArrowRight size={15} className="today-strip-arrow" aria-hidden="true" />
          </div>
          <span className={`today-strip-sub ${hasOverdue ? 'is-overdue' : ''}`}>
            {hasOverdue
              ? `Còn ${overdueTasksCount} việc quá hạn · Bấm để mở nhóm`
              : todayTasksCount > 0
                ? 'Bấm để mở lịch Giao việc nhóm'
                : 'Không có việc trễ hạn · Xem lịch nhóm'}
          </span>
        </div>
      </button>

      {/* 3. Today Pomodoro Focus Minutes */}
      <button
        type="button"
        className="today-strip-card glass-panel pressable tilt-3d is-focus"
        onClick={onOpenPomodoro}
        {...tiltHandlers}
      >
        <div className="today-strip-icon is-focus" aria-hidden="true">
          <Timer size={21} strokeWidth={2.3} />
        </div>
        <div className="today-strip-body">
          <div className="today-strip-top-row">
            <span className="today-strip-title">Tập trung hôm nay</span>
          </div>
          <div className="today-strip-metric-row">
            <span className="today-strip-value">{todayFocusMinutes} phút</span>
            <ArrowRight size={15} className="today-strip-arrow" aria-hidden="true" />
          </div>
          <span className="today-strip-sub is-focus">
            {todayFocusMinutes > 0
              ? 'Bấm để bắt đầu thêm phiên Pomodoro'
              : 'Bấm để mở nhanh đồng hồ Pomodoro'}
          </span>
        </div>
      </button>
    </section>
  );
}

export default React.memo(TodaySummaryStrip);
