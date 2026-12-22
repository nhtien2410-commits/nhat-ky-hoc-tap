import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Brain,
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
  cloudSyncStatus,
  onOpenBackup,
}) {
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const [webglOk, setWebglOk] = useState(() => isWebGLAvailable());
  const [hoveredPart, setHoveredPart] = useState(null);

  const onSelectPartRef = useRef(onSelectPart);
  useEffect(() => {
    onSelectPartRef.current = onSelectPart;
  }, [onSelectPart]);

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
      });
    } catch (err) {
      console.warn('VocabHeroScene fallback:', err);
      setWebglOk(false);
    }

    return () => {
      if (sceneRef.current) {
        sceneRef.current.destroy();
        sceneRef.current = null;
      }
    };
  }, [webglOk]);

  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.setTheme(theme);
    }
  }, [theme]);

  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.updateData({ activePart, partCounts });
    }
  }, [activePart, partCounts]);

  const focusedPartKey = hoveredPart || (activePart !== 'all' ? activePart : null);
  const focusedMeta = focusedPartKey ? TOEIC_PART_MAP[focusedPartKey] : null;
  const focusedCount = focusedPartKey ? partCounts[focusedPartKey] || 0 : stats.totalWords;

  return (
    <section className="vocab-card vocab-hero" aria-label="Tổng quan Sổ Từ Vựng 3D">
      {/* Left: Heading, Stats & Sub-tabs */}
      <div className="vocab-hero-left">
        <div className="vocab-hero-top">
          <div className="vocab-hero-heading">
            <h2 className="vocab-hero-title">Không gian học từ vựng TOEIC</h2>
          </div>

          <span
            className={`vocab-sync-pill ${cloudSyncStatus === 'synced' ? 'synced' : ''}`}
            title={
              cloudSyncStatus === 'synced'
                ? 'Từ vựng và ghi chú tự động đồng bộ với tài khoản Google của bạn'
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
      </div>

      {/* Right: Interactive Three.js 3D TOEIC Crystal Stage */}
      <div className="vocab-3d-shell">
        {webglOk ? (
          <>
            <canvas
              ref={canvasRef}
              className="vocab-3d-canvas"
              aria-label="Mô hình 3D 7 phần TOEIC tương tác"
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
            <div className="vocab-3d-hint">
              Nhấn trực tiếp tinh thể 3D để chọn nhanh Part 1 – Part 7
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
