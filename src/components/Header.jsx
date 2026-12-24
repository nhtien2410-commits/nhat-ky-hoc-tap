import React, { useRef } from 'react';
import {
  BookOpen,
  Cat,
  Sun,
  Moon,
  Download,
  Upload,
  Cloud,
  Languages,
  Search,
  Users,
  Smartphone,
} from 'lucide-react';
import NavigationTabs from './NavigationTabs';
import NotificationBell from './NotificationBell';
import PomodoroWidget from './PomodoroWidget';

const BRAND_META = {
  diary: {
    title: 'Nhật Ký Học Tập',
    subtitle: 'Theo dõi thói quen & kiến thức mỗi ngày',
    icon: BookOpen,
    iconClass: '',
  },
  vocab: {
    title: 'Sổ Từ Vựng',
    subtitle: 'Từ vựng TOEIC Part 1–7, trắc nghiệm & ghi chú',
    icon: Languages,
    iconClass: 'is-vocab',
  },
  tasks: {
    title: 'Giao Việc & Theo Dõi Nhóm',
    subtitle: 'Giao bài tập, cùng học và phê duyệt nhiệm vụ bạn bè',
    icon: Users,
    iconClass: 'is-tasks',
  },
};

function Header({
  theme,
  onToggleTheme,
  catPetEnabled = true,
  onToggleCatPet,
  onExport,
  onImport,
  onOpenSyncModal,
  onOpenProfileModal,
  currentUser,
  activeTab,
  onTabChange,
  pendingTaskCount = 0,
  vocabCount = 0,
  tasks = [],
  onSelectTask,
  pomodoroTodayStats,
  pomodoroOpenSignal = 0,
  onPomodoroComplete,
  onShowToast,
  onOpenCommandPalette,
  canInstallApp = false,
  onInstallApp,
}) {
  const fileInputRef = useRef(null);
  const brand = BRAND_META[activeTab] || BRAND_META.diary;
  const BrandIcon = brand.icon;

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        onImport(event.target.result);
      };
      reader.readAsText(file);
    }
    e.target.value = '';
  };

  return (
    <header className="app-header glass-panel">
      {/* 1. Brand Logo & Title */}
      <div className="brand-wrapper">
        <div className={`brand-icon ${brand.iconClass}`}>
          <BrandIcon size={24} strokeWidth={2.4} />
        </div>
        <div>
          <h1 className="brand-title">{brand.title}</h1>
          <p className="brand-subtitle">{brand.subtitle}</p>
        </div>
      </div>

      {/* 2. Middle Navigation Tabs Switcher (Desktop/Tablet) */}
      <div className="header-tabs-wrapper">
        <NavigationTabs
          activeTab={activeTab}
          onTabChange={onTabChange}
          taskCount={pendingTaskCount}
          vocabCount={vocabCount}
        />
      </div>

      {/* 3. Header Action Buttons */}
      <div className="header-actions">
        <input
          type="file"
          id="diary-import-file"
          name="diaryImportFile"
          ref={fileInputRef}
          style={{ display: 'none' }}
          accept=".json,application/json"
          onChange={handleFileChange}
        />

        {currentUser && (
          <NotificationBell
            tasks={tasks}
            currentUser={currentUser}
            onSelectTask={onSelectTask}
          />
        )}

        {currentUser ? (
          <button
            type="button"
            className="btn profile-header-btn pressable"
            onClick={onOpenProfileModal}
            title={`Hồ sơ cá nhân: ${currentUser.displayName || currentUser.email}`}
          >
            <img
              src={
                currentUser.photoURL ||
                `https://api.dicebear.com/7.x/bottts/svg?seed=${currentUser.uid}`
              }
              alt="Avatar"
              className="header-user-avatar"
              style={{ borderColor: currentUser.accentColor || '#10b981' }}
            />
            <span className="header-user-name">
              {currentUser.displayName
                ? currentUser.displayName.split(' ').pop()
                : 'Hồ sơ'}
            </span>
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-sync-prompt"
            onClick={onOpenSyncModal}
            title="Đăng nhập tài khoản để đồng bộ đám mây"
          >
            <Cloud size={17} />
            <span>Đăng nhập</span>
          </button>
        )}

        {activeTab === 'diary' && (
          <>
            <button
              type="button"
              className="btn btn-icon-only-mobile"
              onClick={onExport}
              title="Tải tệp sao lưu dữ liệu JSON"
              aria-label="Xuất dữ liệu"
            >
              <Download size={18} />
              <span className="btn-label-desktop">Xuất</span>
            </button>

            <button
              type="button"
              className="btn btn-icon-only-mobile"
              onClick={() => fileInputRef.current?.click()}
              title="Nhập lại dữ liệu từ tệp JSON"
              aria-label="Nhập dữ liệu"
            >
              <Upload size={18} />
              <span className="btn-label-desktop">Nhập</span>
            </button>
          </>
        )}

        <button
          type="button"
          className="btn cmd-trigger-btn pressable"
          onClick={onOpenCommandPalette}
          title="Tìm kiếm & lệnh nhanh (Ctrl + K)"
          aria-label="Mở thanh tìm kiếm và lệnh nhanh"
        >
          <Search size={17} aria-hidden="true" />
          <kbd className="cmd-kbd-desktop">Ctrl K</kbd>
        </button>

        <PomodoroWidget
          tasks={tasks}
          todayStats={pomodoroTodayStats}
          openSignal={pomodoroOpenSignal}
          onSessionComplete={onPomodoroComplete}
          onShowToast={onShowToast}
        />

        {canInstallApp && (
          <button
            type="button"
            className="btn btn-icon-only-mobile pressable"
            onClick={onInstallApp}
            title="Cài đặt ứng dụng về điện thoại hoặc máy tính"
            aria-label="Cài App"
          >
            <Smartphone size={18} />
            <span className="btn-label-desktop">Cài App</span>
          </button>
        )}

        {onToggleCatPet && (
          <button
            type="button"
            className={`btn btn-icon ${catPetEnabled ? 'btn-cat-active' : ''}`}
            onClick={onToggleCatPet}
            aria-pressed={catPetEnabled}
            title={
              catPetEnabled
                ? 'Đang bật linh thú mèo (bấm để ẩn)'
                : 'Bật linh thú mèo đi theo chuột'
            }
            aria-label={catPetEnabled ? 'Ẩn linh thú mèo' : 'Bật linh thú mèo'}
          >
            <Cat size={19} />
          </button>
        )}

        <button
          type="button"
          className="btn btn-icon"
          onClick={onToggleTheme}
          title={
            theme === 'dark'
              ? 'Chuyển sang giao diện Sáng'
              : 'Chuyển sang giao diện Tối'
          }
          aria-label="Chuyển chế độ giao diện"
        >
          {theme === 'dark' ? (
            <Sun size={19} color="#fbbf24" />
          ) : (
            <Moon size={19} color="#6366f1" />
          )}
        </button>
      </div>
    </header>
  );
}

export default React.memo(Header);
