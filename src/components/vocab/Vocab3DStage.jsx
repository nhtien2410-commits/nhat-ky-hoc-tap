import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  Database,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import { TOEIC_PART_MAP } from '../../services/vocabConstants';
import { VocabHeroScene } from '../../three/VocabHeroScene';
import { isWebGLAvailable } from '../../three/webglUtils';

const SUB_TABS = [
  { id: 'words', label: 'Từ vựng', icon: BookOpen },
  { id: 'quiz', label: 'Trắc nghiệm', icon: Brain },
  { id: 'notes', label: 'Ghi chú', icon: StickyNote },
];

export default function Vocab3DStage({
  theme,
  activeSubTab,
  onSubTabChange,
  activePart,
  onSelectPart,
  partCounts,
  stats,
  dueWordsCount = 0,
  onStartSrsReview,
  cloudSyncStatus,
  onOpenBackup,
  mascotSignal,
}) {
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const speechTimerRef = useRef(null);
  const [webglOk, setWebglOk] = useState(() => isWebGLAvailable());
  const [hoveredPart, setHoveredPart] = useState(null);
  const [speechBubble, setSpeechBubble] = useState(null);

  const onSelectPartRef = useRef(onSelectPart);
  const statsRef = useRef(stats);

  useEffect(() => {
    onSelectPartRef.current = onSelectPart;
  }, [onSelectPart]);

  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  const showMascotSpeech = (message) => {
    if (!message) return;
    setSpeechBubble(message);
    if (speechTimerRef.current) window.clearTimeout(speechTimerRef.current);
    speechTimerRef.current = window.setTimeout(() => {
      setSpeechBubble(null);
      speechTimerRef.current = null;
    }, 2600);
  };

  useEffect(() => {
    if (!webglOk || !canvasRef.current) return;
    try {
      sceneRef.current = new VocabHeroScene(canvasRef.current, {
        theme,
        activePart,
        partCounts,
        onSelectPart: (partValue) => {
          onSelectPartRef.current(partValue);
        },
        onHoverPart: (partValue) => {
          setHoveredPart(partValue);
        },
        onMascotClick: () => {
          const total = statsRef.current?.totalWords || 0;
          const quotes = [
            total > 0
              ? `Đỉnh quá! Bạn đang có ${total} từ vựng rồi!`
              : 'Chào bạn! Cùng thêm từ tiếng Anh đầu tiên nhé!',
            'Momo luôn đồng hành ôn TOEIC cùng bạn!',
            'Nhấn vào từng tinh thể 3D để đổi Part siêu nhanh!',
          ];
          const pick = quotes[Math.floor(Math.random() * quotes.length)];
          showMascotSpeech(pick);
        },
      });
    } catch (err) {
      console.warn('VocabHeroScene fallback:', err);
      setWebglOk(false);
    }

    return () => {
      if (speechTimerRef.current) window.clearTimeout(speechTimerRef.current);
      if (sceneRef.current) {
        sceneRef.current.destroy();
        sceneRef.current = null;
      }
    };
  }, [webglOk]);

  useEffect(() => {
    if (sceneRef.current) sceneRef.current.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.updateData({ activePart, partCounts });
    }
  }, [activePart, partCounts]);

  useEffect(() => {
    if (!mascotSignal || !mascotSignal.seq) return;
    if (sceneRef.current) {
      sceneRef.current.triggerReaction(mascotSignal.type || 'celebrate');
    }
    if (mascotSignal.message) {
      showMascotSpeech(mascotSignal.message);
    }
  }, [mascotSignal]);

  const focusedPartKey = hoveredPart || (activePart !== 'all' ? activePart : null);
  const focusedMeta = focusedPartKey ? TOEIC_PART_MAP[focusedPartKey] : null;
  const focusedCount = focusedPartKey ? partCounts[focusedPartKey] || 0 : stats.totalWords;

  return (
    <section className="vocab-card vocab-hero" aria-label="Tổng quan Sổ Từ Vựng 3D">
      {/* Left: Heading, Stats & Sub-tabs */}
      <div className="vocab-hero-left">
        <div className="vocab-hero-top">
          <div className="vocab-hero-heading">
            <h2 className="vocab-hero-title">Không gian học từ vựng 3D</h2>
          </div>

          <span
            className={`vocab-sync-pill ${cloudSyncStatus === 'synced' ? 'synced' : ''}`}
            title={
              cloudSyncStatus === 'synced'
                ? 'Từ vựng và ghi chú tự động đồng bộ riêng tư với tài khoản Google của bạn'
                : 'Dữ liệu đang lưu an toàn trên trình duyệt; đăng nhập Google để đồng bộ nhiều thiết bị'
            }
          >
            {cloudSyncStatus === 'synced' ? (
              <>
                <Cloud size={13} aria-hidden="true" />
                <span>Đã đồng bộ đám mây</span>
              </>
            ) : (
              <>
                <CloudOff size={13} aria-hidden="true" />
                <span>Lưu trên máy</span>
              </>
            )}
          </span>
        </div>

        <div className="vocab-stats-row">
          <div className="vocab-stat-tile accent">
            <span className="vocab-stat-label">Tổng từ vựng</span>
            <span className="vocab-stat-value">{stats.totalWords}</span>
          </div>
          <div className="vocab-stat-tile">
            <span className="vocab-stat-label">Đã nắm vững</span>
            <span className="vocab-stat-value">{stats.masteredWords}</span>
          </div>
          <div className="vocab-stat-tile warn">
            <span className="vocab-stat-label">Cần ôn thêm</span>
            <span className="vocab-stat-value">{stats.weakWords}</span>
          </div>
          <div className="vocab-stat-tile">
            <span className="vocab-stat-label">Ghi chú</span>
            <span className="vocab-stat-value">{stats.totalNotes}</span>
          </div>
        </div>

        <div className="vocab-subnav-row">
          <div className="vocab-subtabs" role="tablist" aria-label="Mục trong Sổ từ vựng">
            {SUB_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeSubTab === tab.id;
              const count =
                tab.id === 'words'
                  ? stats.totalWords
                  : tab.id === 'notes'
                    ? stats.totalNotes
                    : null;

              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSubTabChange(tab.id)}
                  className={`vocab-subtab-btn ${active ? 'active' : ''}`}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{tab.label}</span>
                  {count !== null && count > 0 && (
                    <span className="vocab-subtab-count">{count}</span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onOpenBackup}
            className="vocab-btn vocab-btn-sm"
            aria-label="Sao lưu và khôi phục từ vựng JSON"
          >
            <Database size={14} aria-hidden="true" />
            <span>Sao lưu JSON</span>
          </button>
        </div>

        {dueWordsCount > 0 ? (
          <div className="vocab-srs-banner" role="region" aria-label="Ôn tập Thời điểm vàng SRS">
            <div className="vocab-srs-banner-text">
              <Clock size={16} className="vocab-srs-banner-icon" aria-hidden="true" />
              <span>
                <strong>Thời điểm vàng:</strong> {dueWordsCount} từ cần ôn hôm nay
              </span>
            </div>
            <button
              type="button"
              onClick={onStartSrsReview}
              className="vocab-btn vocab-btn-sm vocab-srs-cta"
            >
              <span>Ôn ngay</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
        ) : stats.totalWords > 0 ? (
          <div className="vocab-srs-done-pill" role="status">
            <CheckCircle2 size={15} aria-hidden="true" />
            <span>Đã ôn xong toàn bộ từ hôm nay</span>
          </div>
        ) : null}
      </div>

      {/* Right: Interactive Three.js 3D Mascot & TOEIC Crystal Stage */}
      <div className="vocab-3d-shell">
        {webglOk ? (
          <>
            <canvas
              ref={canvasRef}
              className="vocab-3d-canvas"
              aria-label="Linh vật 3D Momo và 7 tinh thể TOEIC tương tác"
            />
            <div className="vocab-3d-overlay-top">
              <span className="vocab-3d-pill">
                <Sparkles size={12} aria-hidden="true" />
                {focusedMeta
                  ? `${focusedMeta.label} · ${focusedMeta.subtitle}`
                  : 'Toàn bộ 7 Part TOEIC'}
              </span>
              <span className="vocab-3d-pill">{focusedCount} từ</span>
            </div>

            {speechBubble && (
              <div className="vocab-mascot-speech" role="status">
                {speechBubble}
              </div>
            )}

            <div className="vocab-3d-hint">
              Nhấn Momo 3D hoặc tinh thể để tương tác nhanh Part 1 – Part 7
            </div>
          </>
        ) : (
          <div className="vocab-3d-fallback">
            <Sparkles size={24} aria-hidden="true" />
            <span>Sổ từ vựng TOEIC Part 1 – Part 7</span>
          </div>
        )}
      </div>
    </section>
  );
}
