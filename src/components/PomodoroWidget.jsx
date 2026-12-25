import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Timer,
  Play,
  Pause,
  Square,
  SkipForward,
  Volume2,
  VolumeX,
  BookOpen,
  Languages,
  Lightbulb,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  POMODORO_PRESETS,
  formatCountdown,
  computeRemainingSeconds,
  recordPomodoroSession,
  loadPomodoroSoundPreference,
  savePomodoroSoundPreference,
  playPomodoroChime,
} from '../services/pomodoroService';
import { formatDateKey } from '../services/dateUtils';
import { emitCatPet } from '../services/catPetBus';
import '../styles/pomodoro.css';

const TARGET_OPTIONS = [
  { type: 'english', label: 'Học Tiếng Anh / TOEIC', shortLabel: 'TOEIC', icon: Languages },
  { type: 'reading', label: 'Đọc sách', shortLabel: 'Đọc sách', icon: BookOpen },
  { type: 'knowledge', label: 'Kiến thức mới', shortLabel: 'Kiến thức', icon: Lightbulb },
];

const MINI_RING_RADIUS = 16;
const MINI_RING_CIRC = 2 * Math.PI * MINI_RING_RADIUS;
const DIAL_RADIUS = 64;
const DIAL_CIRC = 2 * Math.PI * DIAL_RADIUS;

export default function PomodoroWidget({
  tasks = [],
  todayStats = { minutes: 0, sessions: 0, lastTarget: '' },
  onSessionComplete,
  onShowToast,
  openSignal = 0,
  variant = 'header',
  railExpanded = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [presetId, setPresetId] = useState(POMODORO_PRESETS[0].id);
  const [phase, setPhase] = useState('work'); // 'work' | 'break'
  const [status, setStatus] = useState('idle'); // 'idle' | 'running' | 'paused'
  const [remainingSeconds, setRemainingSeconds] = useState(POMODORO_PRESETS[0].workMin * 60);
  const [targetType, setTargetType] = useState('english');
  const [targetTaskId, setTargetTaskId] = useState('');
  const [targetLabel, setTargetLabel] = useState(TARGET_OPTIONS[0].label);
  const [soundEnabled, setSoundEnabled] = useState(() => loadPomodoroSoundPreference());

  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const endTimestampRef = useRef(null);
  const completedEndTsRef = useRef(null);
  const lastOpenSignalRef = useRef(openSignal);
  const [popoverStyle, setPopoverStyle] = useState(null);

  const activePreset = useMemo(
    () => POMODORO_PRESETS.find((p) => p.id === presetId) || POMODORO_PRESETS[0],
    [presetId]
  );

  const incompleteTasks = useMemo(
    () => (Array.isArray(tasks) ? tasks.filter((t) => t && t.status !== 'completed') : []),
    [tasks]
  );

  // Refs for latest values inside timer completion handler without restarting interval
  const latestRef = useRef({});
  useEffect(() => {
    latestRef.current = {
      phase,
      activePreset,
      targetType,
      targetLabel,
      soundEnabled,
      onSessionComplete,
      onShowToast,
    };
  }, [phase, activePreset, targetType, targetLabel, soundEnabled, onSessionComplete, onShowToast]);

  // Allow external triggers (Today Strip, Ctrl+K) to open the popover
  useEffect(() => {
    if (openSignal > 0 && openSignal !== lastOpenSignalRef.current) {
      lastOpenSignalRef.current = openSignal;
      setIsOpen(true);
    }
  }, [openSignal]);

  // Position portaled popover relative to trigger button & clamp to viewport
  useLayoutEffect(() => {
    if (!isOpen || typeof window === 'undefined') return undefined;

    const updatePosition = () => {
      const btn = triggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      if (vw <= 640) {
        const top = Math.max(12, Math.min(rect.bottom + 8, vh - 200));
        const maxHeight = Math.max(160, vh - top - 12);
        setPopoverStyle({
          top: `${Math.round(top)}px`,
          left: '12px',
          right: '12px',
          width: 'auto',
          maxHeight: `${Math.round(maxHeight)}px`,
        });
        return;
      }

      const popWidth = Math.min(332, vw - 24);
      const isRailDesktop = variant === 'rail-hero' && vw > 900;

      if (isRailDesktop) {
        const left = Math.min(rect.right + 14, vw - popWidth - 12);
        const estimatedHeight = 480;
        const preferredTop = Math.max(
          16,
          Math.min(rect.top - 110, vh - Math.min(estimatedHeight, vh - 32) - 16)
        );
        const maxHeight = Math.max(220, vh - preferredTop - 16);
        setPopoverStyle({
          top: `${Math.round(preferredTop)}px`,
          left: `${Math.round(left)}px`,
          right: 'auto',
          width: `${Math.round(popWidth)}px`,
          maxHeight: `${Math.round(maxHeight)}px`,
        });
        return;
      }

      const left = Math.max(12, Math.min(rect.right - popWidth, vw - popWidth - 12));
      const preferredTop = Math.max(12, rect.bottom + 10);
      const spaceBelow = vh - preferredTop - 12;
      const top =
        spaceBelow >= 240
          ? preferredTop
          : Math.max(12, vh - Math.min(540, vh - 24) - 12);
      const maxHeight = Math.max(200, vh - top - 12);

      setPopoverStyle({
        top: `${Math.round(top)}px`,
        left: `${Math.round(left)}px`,
        right: 'auto',
        width: `${Math.round(popWidth)}px`,
        maxHeight: `${Math.round(maxHeight)}px`,
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, variant]);

  // Close popover on outside click (checking both trigger & portaled popover) or Escape key
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleClickOutside = (e) => {
      const insideTrigger = containerRef.current?.contains(e.target);
      const insidePopover = popoverRef.current?.contains(e.target);
      if (!insideTrigger && !insidePopover) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Drift-free countdown driven by absolute endTimestamp + visibilitychange catch-up
  useEffect(() => {
    if (status !== 'running') return undefined;

    const handleComplete = (finishedEndTs) => {
      if (completedEndTsRef.current === finishedEndTs) return;
      completedEndTsRef.current = finishedEndTs;

      const cur = latestRef.current;
      if (cur.soundEnabled) {
        playPomodoroChime();
      }

      if (cur.phase === 'work') {
        const dateKey = formatDateKey(new Date());
        const updatedStats = recordPomodoroSession(
          dateKey,
          cur.activePreset.workMin,
          cur.targetLabel
        );

        cur.onSessionComplete?.({
          minutes: cur.activePreset.workMin,
          targetType: cur.targetType,
          targetLabel: cur.targetLabel,
          todayStats: updatedStats,
        });

        emitCatPet('pomodoro_complete', {
          minutes: cur.activePreset.workMin,
          targetLabel: cur.targetLabel,
        });

        cur.onShowToast?.(
          `Hoàn thành ${cur.activePreset.workMin} phút tập trung! Nghỉ ngắn ${cur.activePreset.breakMin} phút nhé.`,
          'success'
        );

        const breakSeconds = cur.activePreset.breakMin * 60;
        const breakEndTs = Date.now() + breakSeconds * 1000;
        endTimestampRef.current = breakEndTs;
        setPhase('break');
        setRemainingSeconds(breakSeconds);
        setStatus('running');
      } else {
        endTimestampRef.current = null;
        cur.onShowToast?.(
          'Hết giờ nghỉ ngắn! Sẵn sàng cho phiên tập trung tiếp theo.',
          'info'
        );
        setPhase('work');
        setRemainingSeconds(cur.activePreset.workMin * 60);
        setStatus('idle');
      }
    };

    const syncTick = () => {
      const endTs = endTimestampRef.current;
      if (!Number.isFinite(endTs)) return;
      const rem = computeRemainingSeconds(endTs, Date.now());
      setRemainingSeconds((prev) => (prev === rem ? prev : rem));
      if (rem <= 0) {
        handleComplete(endTs);
      }
    };

    const timerId = window.setInterval(syncTick, 250);
    document.addEventListener('visibilitychange', syncTick);

    return () => {
      window.clearInterval(timerId);
      document.removeEventListener('visibilitychange', syncTick);
    };
  }, [status]);

  const totalPhaseSeconds =
    phase === 'work' ? activePreset.workMin * 60 : activePreset.breakMin * 60;
  const progress =
    totalPhaseSeconds > 0
      ? Math.min(1, Math.max(0, 1 - remainingSeconds / totalPhaseSeconds))
      : 0;

  const isActiveSession = status === 'running' || status === 'paused';
  const isBreak = phase === 'break';
  const countdownText = formatCountdown(remainingSeconds);

  const handleSelectPreset = (preset) => {
    if (status === 'running') return;
    endTimestampRef.current = null;
    completedEndTsRef.current = null;
    setPresetId(preset.id);
    setPhase('work');
    setStatus('idle');
    setRemainingSeconds(preset.workMin * 60);
  };

  const handleSelectQuickTarget = (option) => {
    setTargetType(option.type);
    setTargetTaskId('');
    setTargetLabel(option.label);
  };

  const handleSelectTaskTarget = (e) => {
    const taskId = e.target.value;
    if (!taskId) {
      handleSelectQuickTarget(TARGET_OPTIONS[0]);
      return;
    }
    const found = incompleteTasks.find((t) => t.id === taskId);
    if (found) {
      setTargetType('task');
      setTargetTaskId(found.id);
      setTargetLabel(found.title || 'Công việc nhóm');
    }
  };

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      savePomodoroSoundPreference(next);
      return next;
    });
  };

  const handleStartOrResume = () => {
    const startSeconds =
      remainingSeconds > 0 ? remainingSeconds : totalPhaseSeconds;
    endTimestampRef.current = Date.now() + startSeconds * 1000;
    completedEndTsRef.current = null;
    setRemainingSeconds(startSeconds);
    setStatus('running');

    if (phase === 'work') {
      emitCatPet('pomodoro_start', {
        minutes: activePreset.workMin,
        targetLabel,
      });
    }
  };

  const handlePause = () => {
    const rem = Number.isFinite(endTimestampRef.current)
      ? computeRemainingSeconds(endTimestampRef.current, Date.now())
      : remainingSeconds;
    endTimestampRef.current = null;
    setRemainingSeconds(rem);
    setStatus('paused');

    if (phase === 'work') {
      emitCatPet('pomodoro_stop');
    }
  };

  const handleStopEarly = () => {
    const wasRunningWork = phase === 'work' && status === 'running';
    const wasWork = phase === 'work';
    endTimestampRef.current = null;
    completedEndTsRef.current = null;
    setPhase('work');
    setStatus('idle');
    setRemainingSeconds(activePreset.workMin * 60);

    if (wasWork) {
      if (wasRunningWork) {
        emitCatPet('pomodoro_stop');
      }
      onShowToast?.('Đã kết thúc sớm phiên tập trung.', 'info');
    }
  };

  const handleSkipBreak = () => {
    endTimestampRef.current = null;
    completedEndTsRef.current = null;
    setPhase('work');
    setStatus('idle');
    setRemainingSeconds(activePreset.workMin * 60);
  };

  const triggerLabel = isActiveSession
    ? `${isBreak ? 'Giờ nghỉ ngắn' : 'Đang tập trung'}: còn ${countdownText} (bấm để mở)`
    : `Đồng hồ tập trung Pomodoro (Hôm nay: ${todayStats.minutes || 0} phút)`;

  const isRailHero = variant === 'rail-hero';

  return (
    <div
      className={`pomodoro-widget ${isRailHero ? 'is-rail-hero' : ''}`}
      ref={containerRef}
    >
      <button
        ref={triggerRef}
        type="button"
        className={
          isRailHero
            ? `rail-hero-3d ${isActiveSession ? 'is-running' : ''} ${isBreak ? 'is-break' : ''} ${railExpanded ? 'is-expanded' : ''}`
            : `btn pomodoro-trigger pressable ${
                isActiveSession ? 'is-active' : 'btn-icon'
              } ${isBreak ? 'is-break' : ''} ${status === 'paused' ? 'is-paused' : ''}`
        }
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={triggerLabel}
        title={isRailHero ? undefined : triggerLabel}
      >
        {isRailHero ? (
          <>
            <span className="rail-hero-3d-inner">
              {isActiveSession ? (
                <span className="rail-hero-countdown tabular-nums">{countdownText}</span>
              ) : (
                <Timer size={21} strokeWidth={2.3} aria-hidden="true" />
              )}
              {railExpanded && (
                <span className="rail-hero-label">
                  {isActiveSession
                    ? isBreak
                      ? 'Đang nghỉ ngắn'
                      : 'Đang tập trung'
                    : 'Pomodoro'}
                </span>
              )}
            </span>
            {!railExpanded && (
              <span className="rail-tip" role="tooltip">
                {isActiveSession
                  ? `${isBreak ? 'Nghỉ ngắn' : 'Tập trung'} · ${countdownText}`
                  : `Pomodoro tập trung (${todayStats.minutes || 0}p hôm nay)`}
              </span>
            )}
          </>
        ) : (
          <>
            <span className="pomodoro-trigger-icon-wrap" aria-hidden="true">
              {isActiveSession && (
                <svg className="pomodoro-mini-ring" viewBox="0 0 38 38" width="36" height="36">
                  <circle
                    className="pomodoro-mini-ring-bg"
                    cx="19"
                    cy="19"
                    r={MINI_RING_RADIUS}
                  />
                  <circle
                    className="pomodoro-mini-ring-fill"
                    cx="19"
                    cy="19"
                    r={MINI_RING_RADIUS}
                    strokeDasharray={MINI_RING_CIRC}
                    strokeDashoffset={MINI_RING_CIRC * (1 - progress)}
                  />
                </svg>
              )}
              <Timer size={18} />
            </span>

            {isActiveSession && (
              <span className="pomodoro-trigger-time tabular-nums">{countdownText}</span>
            )}
          </>
        )}
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            className="pomodoro-popover glass-panel"
            style={popoverStyle || undefined}
            role="dialog"
            aria-label="Đồng hồ tập trung Pomodoro"
          >
          <div className="pomodoro-popover-header">
            <div className="pomodoro-title-group">
              <span className={`pomodoro-phase-badge ${isBreak ? 'is-break' : ''}`}>
                {isBreak ? 'Nghỉ ngắn' : 'Tập trung'}
              </span>
              <h2 className="pomodoro-popover-title">Pomodoro</h2>
            </div>

            <div className="pomodoro-header-controls">
              <button
                type="button"
                className={`pomodoro-icon-btn ${soundEnabled ? 'is-on' : ''}`}
                onClick={handleToggleSound}
                aria-pressed={soundEnabled}
                aria-label={
                  soundEnabled
                    ? 'Tắt chuông báo kết thúc'
                    : 'Bật chuông nhẹ khi kết thúc'
                }
                title={
                  soundEnabled
                    ? 'Đang bật chuông nhẹ (mặc định tắt)'
                    : 'Đang im lặng — chỉ báo bằng thông báo & bé mèo'
                }
              >
                {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
              </button>

              <button
                type="button"
                className="pomodoro-icon-btn"
                onClick={() => setIsOpen(false)}
                aria-label="Đóng đồng hồ tập trung"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Circular Countdown Dial */}
          <div className={`pomodoro-dial-wrap ${isBreak ? 'is-break' : ''}`}>
            <svg viewBox="0 0 156 156" className="pomodoro-dial-svg" aria-hidden="true">
              <defs>
                <linearGradient id="pomoWorkGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#14b8a6" />
                  <stop offset="100%" stopColor="#7c3aed" />
                </linearGradient>
                <linearGradient id="pomoBreakGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#0ea5e9" />
                </linearGradient>
              </defs>
              <circle className="pomodoro-dial-track" cx="78" cy="78" r={DIAL_RADIUS} />
              <circle
                className="pomodoro-dial-progress"
                cx="78"
                cy="78"
                r={DIAL_RADIUS}
                stroke={isBreak ? 'url(#pomoBreakGrad)' : 'url(#pomoWorkGrad)'}
                strokeDasharray={DIAL_CIRC}
                strokeDashoffset={DIAL_CIRC * (1 - progress)}
              />
            </svg>
            <div className="pomodoro-dial-center">
              <span className="pomodoro-dial-time" aria-live="off">
                {countdownText}
              </span>
              <span className="pomodoro-dial-target" title={targetLabel}>
                {isBreak ? 'Thả lỏng mắt & uống nước' : targetLabel}
              </span>
            </div>
          </div>

          {/* Preset Selector */}
          <div className="pomodoro-section">
            <span className="pomodoro-section-label">Thời lượng</span>
            <div className="pomodoro-presets">
              {POMODORO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`pomodoro-preset-chip ${
                    preset.id === presetId ? 'is-selected' : ''
                  }`}
                  onClick={() => handleSelectPreset(preset)}
                  disabled={status === 'running'}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Focus Target Selector */}
          <div className="pomodoro-section">
            <span className="pomodoro-section-label">Mục tiêu phiên học</span>
            <div className="pomodoro-targets">
              {TARGET_OPTIONS.map((option) => {
                const Icon = option.icon;
                const selected = targetType === option.type;
                return (
                  <button
                    key={option.type}
                    type="button"
                    className={`pomodoro-target-chip ${selected ? 'is-selected' : ''}`}
                    onClick={() => handleSelectQuickTarget(option)}
                    title={option.label}
                  >
                    <Icon size={14} aria-hidden="true" />
                    <span>{option.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            {incompleteTasks.length > 0 && (
              <select
                className="pomodoro-task-select"
                value={targetTaskId}
                onChange={handleSelectTaskTarget}
                aria-label="Chọn công việc nhóm cần tập trung"
              >
                <option value="">Hoặc gắn với việc nhóm...</option>
                {incompleteTasks.map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Action Buttons */}
          <div className="pomodoro-actions">
            {status === 'running' ? (
              <button
                type="button"
                className="btn pomodoro-btn-main pressable"
                onClick={handlePause}
              >
                <Pause size={16} />
                <span>Tạm dừng</span>
              </button>
            ) : (
              <button
                type="button"
                className={`btn btn-primary pomodoro-btn-main pressable ${
                  isBreak ? 'is-break' : ''
                }`}
                onClick={handleStartOrResume}
              >
                <Play size={16} />
                <span>
                  {status === 'paused'
                    ? 'Tiếp tục'
                    : isBreak
                      ? 'Bắt đầu nghỉ'
                      : 'Bắt đầu tập trung'}
                </span>
              </button>
            )}

            {isBreak ? (
              <button
                type="button"
                className="btn pomodoro-btn-secondary pressable"
                onClick={handleSkipBreak}
              >
                <SkipForward size={16} />
                <span>Bỏ qua nghỉ</span>
              </button>
            ) : isActiveSession ? (
              <button
                type="button"
                className="btn pomodoro-btn-secondary pressable"
                onClick={handleStopEarly}
              >
                <Square size={15} />
                <span>Kết thúc sớm</span>
              </button>
            ) : null}
          </div>

          {/* Today Summary Footer */}
          <div className="pomodoro-footer">
            <div className="pomodoro-footer-stat">
              <CheckCircle2 size={14} className="pomodoro-footer-icon" aria-hidden="true" />
              <span>
                Hôm nay: <strong>{todayStats.sessions || 0}</strong> phiên ·{' '}
                <strong>{todayStats.minutes || 0}</strong> phút
              </span>
            </div>
            {todayStats.lastTarget && (
              <div className="pomodoro-footer-last" title={todayStats.lastTarget}>
                Gần nhất: {todayStats.lastTarget}
              </div>
            )}
          </div>
          </div>,
          document.body
        )}
    </div>
  );
}
