import React, { useRef } from 'react';
import {
  ChevronRight,
  Cloud,
  Download,
  Smartphone,
  Upload,
} from 'lucide-react';
import PomodoroWidget from './PomodoroWidget';
import NotificationBell from './NotificationBell';
import '../styles/left-rail.css';

/* Crisp Multi-Tone 3D-Styled Vector Icons Matching the Sleek Icon Rail Aesthetic */
function DiaryIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 10.5L12 3l9 7.5V20a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 20v-9.5Z"
        fill="#38bdf8"
        stroke="#e0f2fe"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <rect x="9.25" y="13" width="5.5" height="8.5" rx="1.5" fill="#fbbf24" />
    </svg>
  );
}

function VocabCardsIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="6.5" y="2.8" width="13" height="16.2" rx="3.2" fill="#fde68a" opacity="0.88" />
      <rect
        x="4"
        y="5.2"
        width="13"
        height="16.2"
        rx="3.2"
        fill="#facc15"
        stroke="#fef9c3"
        strokeWidth="1.2"
      />
      <line x1="7.4" y1="10.4" x2="13.6" y2="10.4" stroke="#92400e" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="7.4" y1="14.2" x2="11.6" y2="14.2" stroke="#92400e" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function QuizPuzzleIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M10.5 3.6a2 2 0 1 1 3 0V5h3.5A2 2 0 0 1 19 7v3.5h1.4a2 2 0 1 1 0 3H19V17a2 2 0 0 1-2 2h-3.5v1.4a2 2 0 1 1-3 0V19H7a2 2 0 0 1-2-2v-3.5H3.6a2 2 0 1 1 0-3H5V7a2 2 0 0 1 2-2h3.5V3.6Z"
        fill="#fb923c"
        stroke="#ffedd5"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function NotesPadIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect
        x="4"
        y="3.5"
        width="13"
        height="17"
        rx="2.8"
        fill="#f8fafc"
        stroke="#cbd5e1"
        strokeWidth="1.2"
      />
      <line x1="7.4" y1="8.4" x2="13.4" y2="8.4" stroke="#38bdf8" strokeWidth="1.7" strokeLinecap="round" />
      <line x1="7.4" y1="12" x2="12" y2="12" stroke="#94a3b8" strokeWidth="1.7" strokeLinecap="round" />
      <path
        d="M13.6 16.5L19.1 11l2 2-5.5 5.5-2.6.6.6-2.6Z"
        fill="#facc15"
        stroke="#a16207"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TeamTasksIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="#22c55e" stroke="#dcfce7" strokeWidth="1.2" />
      <path
        d="M8.5 12.2l2.3 2.3 4.8-5"
        stroke="#ffffff"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SearchToolIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="6.8" fill="rgba(56,189,248,0.2)" stroke="#38bdf8" strokeWidth="2" />
      <path d="m20 20-3.6-3.6" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function CatToolIcon({ active }) {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 6c.6 0 1.2.1 1.8.2C15.5 4.3 18.4 3.6 19.6 4.2c1.2.6-.3 6.2-.3 6.2.5.9.9 2 .9 3.1 0 3.7-3.6 6.5-8.2 6.5S3.8 17.2 3.8 13.5c0-1.1.4-2.2.9-3.1 0 0-1.5-5.6-.3-6.2 1.2-.6 4.1.1 5.8 2 .6-.1 1.2-.2 1.8-.2Z"
        fill={active ? '#fdba74' : 'rgba(148,163,184,0.35)'}
        stroke={active ? '#ffedd5' : '#94a3b8'}
        strokeWidth="1.3"
      />
      <circle cx="9.2" cy="13" r="1.25" fill="#0f172a" />
      <circle cx="14.8" cy="13" r="1.25" fill="#0f172a" />
    </svg>
  );
}

function ThemeToolIcon({ theme }) {
  if (theme === 'dark') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="4.5" fill="#fbbf24" />
        <path
          d="M12 2.5v2M12 19.5v2M4.5 12h-2M21.5 12h-2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"
          stroke="#fcd34d"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11Z"
        fill="#6366f1"
        stroke="#c7d2fe"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LeftNavigationRail({
  expanded = false,
  onToggleExpand,
  activeTab,
  vocabSubTab = 'words',
  onSelectSection,
  theme,
  onToggleTheme,
  catPetEnabled = true,
  onToggleCatPet,
  onOpenCommandPalette,
  onExport,
  onImport,
  onOpenSyncModal,
  onOpenProfileModal,
  currentUser,
  pendingTaskCount = 0,
  vocabCount = 0,
  dueVocabCount = 0,
  userLevel = 1,
  tasks = [],
  onSelectTask,
  pomodoroTodayStats,
  onPomodoroComplete,
  onShowToast,
  pomodoroOpenSignal = 0,
  canInstallApp = false,
  onInstallApp,
}) {
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        onImport?.(event.target.result);
      };
      reader.readAsText(file);
    }
    e.target.value = '';
  };

  const navItems = [
    {
      id: 'diary',
      label: 'Nhật ký học tập',
      shortLabel: 'Nhật ký',
      sub: 'Thói quen mỗi ngày',
      icon: <DiaryIcon />,
      isActive: activeTab === 'diary',
      hasDot: false,
      onClick: () => onSelectSection('diary'),
    },
    {
      id: 'vocab',
      label: 'Sổ từ vựng',
      shortLabel: 'Từ vựng',
      sub: `${vocabCount} từ TOEIC`,
      icon: <VocabCardsIcon />,
      isActive: activeTab === 'vocab' && vocabSubTab === 'words',
      hasDot: false,
      onClick: () => onSelectSection('vocab', 'words'),
    },
    {
      id: 'quiz',
      label: 'Trắc nghiệm TOEIC',
      shortLabel: 'Trắc nghiệm',
      sub: dueVocabCount > 0 ? `${dueVocabCount} từ đến hạn ôn` : 'Luyện 5 chế độ',
      icon: <QuizPuzzleIcon />,
      isActive: activeTab === 'vocab' && vocabSubTab === 'quiz',
      hasDot: dueVocabCount > 0,
      onClick: () => onSelectSection('vocab', 'quiz'),
    },
    {
      id: 'notes',
      label: 'Ghi chú học tập',
      shortLabel: 'Ghi chú',
      sub: 'Mẹo & ngữ pháp',
      icon: <NotesPadIcon />,
      isActive: activeTab === 'vocab' && vocabSubTab === 'notes',
      hasDot: false,
      onClick: () => onSelectSection('vocab', 'notes'),
    },
    {
      id: 'tasks',
      label: 'Giao việc nhóm',
      shortLabel: 'Việc nhóm',
      sub: pendingTaskCount > 0 ? `${pendingTaskCount} việc cần xử lý` : 'Lịch học nhóm',
      icon: <TeamTasksIcon />,
      isActive: activeTab === 'tasks',
      hasDot: pendingTaskCount > 0,
      onClick: () => onSelectSection('tasks'),
    },
  ];

  const userInitial = currentUser?.displayName
    ? currentUser.displayName.trim().charAt(0).toUpperCase()
    : currentUser?.email
      ? currentUser.email.trim().charAt(0).toUpperCase()
      : 'G';

  return (
    <aside
      className={`left-rail ${expanded ? 'is-expanded' : ''}`}
      aria-label="Thanh điều hướng chính"
    >
      <input
        type="file"
        id="diary-import-file"
        name="diaryImportFile"
        ref={fileInputRef}
        style={{ display: 'none' }}
        accept=".json,application/json"
        onChange={handleFileChange}
      />

      {/* TOP SECTION: Expand toggle + 5 Main Colorful 3D Navigation Icons */}
      <div className="rail-section rail-nav-group">
        <div className="rail-brand-row">
          {expanded && (
            <div className="rail-brand-text">
              <span className="rail-brand-name">Nhật Ký 3D</span>
              <span className="rail-brand-sub">TOEIC &amp; Nhóm</span>
            </div>
          )}
          <button
            type="button"
            className="rail-expand-btn"
            onClick={onToggleExpand}
            aria-expanded={expanded}
            aria-label={expanded ? 'Thu gọn thanh điều hướng' : 'Mở rộng thanh điều hướng'}
            title={expanded ? 'Thu gọn về dạng biểu tượng' : 'Mở rộng hiện tên mục'}
          >
            <ChevronRight
              size={16}
              className={`rail-expand-chevron ${expanded ? 'is-rotated' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>

        <nav className="rail-nav-list" role="tablist" aria-label="Các mục chính">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={item.isActive}
              aria-label={item.label}
              onClick={item.onClick}
              className={`rail-btn rail-nav-btn ${item.isActive ? 'is-active' : ''}`}
            >
              <span className="rail-icon-box">
                {item.icon}
                {item.hasDot && <span className="rail-notif-dot" aria-hidden="true" />}
              </span>
              <span className="rail-mobile-label">{item.shortLabel}</span>
              {expanded ? (
                <span className="rail-item-meta">
                  <span className="rail-item-title">{item.label}</span>
                  <span className="rail-item-sub tabular-nums">{item.sub}</span>
                </span>
              ) : (
                <span className="rail-tip" role="tooltip">
                  {item.label} · <span className="rail-tip-accent">{item.sub}</span>
                </span>
              )}
            </button>
          ))}
        </nav>
      </div>

      {/* MIDDLE SECTION: 3D Hero Pomodoro Button + Compact Utility Tools */}
      <div className="rail-section rail-tools-group">
        <PomodoroWidget
          tasks={tasks}
          todayStats={pomodoroTodayStats}
          onSessionComplete={onPomodoroComplete}
          onShowToast={onShowToast}
          openSignal={pomodoroOpenSignal}
          variant="rail-hero"
          railExpanded={expanded}
        />

        {onOpenCommandPalette && (
          <button
            type="button"
            className="rail-btn rail-tool-btn"
            onClick={onOpenCommandPalette}
            aria-label="Tìm nhanh và thêm từ (Ctrl + K)"
          >
            <span className="rail-icon-box">
              <SearchToolIcon />
            </span>
            {expanded ? (
              <span className="rail-item-row">
                <span className="rail-item-label">Tìm nhanh</span>
                <kbd className="rail-kbd">Ctrl K</kbd>
              </span>
            ) : (
              <span className="rail-tip" role="tooltip">
                Tìm &amp; thêm nhanh <span className="rail-tip-accent">(Ctrl + K)</span>
              </span>
            )}
          </button>
        )}

        {currentUser && (
          <NotificationBell
            tasks={tasks}
            currentUser={currentUser}
            onSelectTask={onSelectTask}
            variant="rail"
            railExpanded={expanded}
          />
        )}

        {onToggleCatPet && (
          <button
            type="button"
            className={`rail-btn rail-tool-btn ${catPetEnabled ? 'is-cat-on' : ''}`}
            onClick={onToggleCatPet}
            aria-pressed={catPetEnabled}
            aria-label={catPetEnabled ? 'Ẩn linh thú mèo' : 'Bật linh thú mèo'}
          >
            <span className="rail-icon-box">
              <CatToolIcon active={catPetEnabled} />
            </span>
            {expanded ? (
              <span className="rail-item-row">
                <span className="rail-item-label">Linh thú mèo</span>
                <span className={`rail-status-tag ${catPetEnabled ? 'is-on' : ''}`}>
                  {catPetEnabled ? 'Bật' : 'Tắt'}
                </span>
              </span>
            ) : (
              <span className="rail-tip" role="tooltip">
                {catPetEnabled ? 'Linh thú mèo: Đang bật' : 'Bật linh thú mèo'}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          className="rail-btn rail-tool-btn"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        >
          <span className="rail-icon-box">
            <ThemeToolIcon theme={theme} />
          </span>
          {expanded ? (
            <span className="rail-item-label">
              {theme === 'dark' ? 'Chế độ Tối' : 'Chế độ Sáng'}
            </span>
          ) : (
            <span className="rail-tip" role="tooltip">
              {theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
            </span>
          )}
        </button>

        {activeTab === 'diary' && (
          <div className="rail-diary-io">
            <button
              type="button"
              className="rail-btn rail-tool-btn"
              onClick={onExport}
              aria-label="Xuất sao lưu Nhật ký JSON"
            >
              <span className="rail-icon-box">
                <Download size={18} style={{ color: '#2dd4bf' }} aria-hidden="true" />
              </span>
              {expanded ? (
                <span className="rail-item-label">Xuất Nhật ký</span>
              ) : (
                <span className="rail-tip" role="tooltip">
                  Xuất sao lưu Nhật ký JSON
                </span>
              )}
            </button>
            <button
              type="button"
              className="rail-btn rail-tool-btn"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Nhập lại dữ liệu Nhật ký JSON"
            >
              <span className="rail-icon-box">
                <Upload size={18} style={{ color: '#a78bfa' }} aria-hidden="true" />
              </span>
              {expanded ? (
                <span className="rail-item-label">Nhập Nhật ký</span>
              ) : (
                <span className="rail-tip" role="tooltip">
                  Nhập lại Nhật ký JSON
                </span>
              )}
            </button>
          </div>
        )}

        {canInstallApp && onInstallApp && (
          <button
            type="button"
            className="rail-btn rail-tool-btn"
            onClick={onInstallApp}
            aria-label="Cài ứng dụng lên màn hình chính"
          >
            <span className="rail-icon-box">
              <Smartphone size={18} style={{ color: '#34d399' }} aria-hidden="true" />
            </span>
            {expanded ? (
              <span className="rail-item-label">Cài App</span>
            ) : (
              <span className="rail-tip" role="tooltip">
                Cài như App trên máy
              </span>
            )}
          </button>
        )}
      </div>

      {/* BOTTOM SECTION: Circular User Avatar + Level Pill Badge */}
      <div className="rail-section rail-profile-group">
        {currentUser ? (
          <button
            type="button"
            className="rail-btn rail-avatar-btn"
            onClick={onOpenProfileModal}
            aria-label={`Hồ sơ cá nhân ${currentUser.displayName || ''}, cấp độ ${userLevel}`}
          >
            <span className="rail-avatar-wrap">
              {currentUser.photoURL ? (
                <img
                  src={currentUser.photoURL}
                  alt="Ảnh đại diện"
                  className="rail-avatar-img"
                />
              ) : (
                <span className="rail-avatar-fallback">{userInitial}</span>
              )}
              <span className="rail-lv-badge tabular-nums">Lv.{userLevel}</span>
            </span>
            {expanded ? (
              <span className="rail-item-meta">
                <span className="rail-item-title">
                  {currentUser.displayName
                    ? currentUser.displayName.split(' ').pop()
                    : 'Hồ sơ'}
                </span>
                <span className="rail-item-sub rail-sync-ok">Đã đồng bộ cloud</span>
              </span>
            ) : (
              <span className="rail-tip" role="tooltip">
                {currentUser.displayName || 'Hồ sơ'} ·{' '}
                <span className="rail-tip-accent">Lv.{userLevel}</span>
              </span>
            )}
          </button>
        ) : (
          <button
            type="button"
            className="rail-btn rail-avatar-btn"
            onClick={onOpenSyncModal}
            aria-label="Đăng nhập Google để đồng bộ đám mây"
          >
            <span className="rail-avatar-wrap">
              <span className="rail-avatar-guest">
                <Cloud size={18} aria-hidden="true" />
              </span>
              <span className="rail-lv-badge tabular-nums">Lv.{userLevel}</span>
            </span>
            {expanded ? (
              <span className="rail-item-meta">
                <span className="rail-item-title">Đăng nhập</span>
                <span className="rail-item-sub">Đồng bộ đám mây</span>
              </span>
            ) : (
              <span className="rail-tip" role="tooltip">
                Đăng nhập Google · <span className="rail-tip-accent">Đồng bộ cloud</span>
              </span>
            )}
          </button>
        )}
      </div>
    </aside>
  );
}

export default React.memo(LeftNavigationRail);
