import React from 'react';
import { BookOpen, Languages, Users } from 'lucide-react';

export default function NavigationTabs({
  activeTab,
  onTabChange,
  taskCount = 0,
  vocabCount = 0,
}) {
  const badgeText = taskCount > 9 ? '9+' : String(taskCount);
  const badgeLabel = `${taskCount} việc cần bạn xử lý`;

  return (
    <div className="nav-tabs-container" role="tablist">
      <button
        type="button"
        className={`nav-tab-btn ${activeTab === 'diary' ? 'active' : ''}`}
        onClick={() => onTabChange('diary')}
        role="tab"
        aria-selected={activeTab === 'diary'}
        aria-label="Nhật ký học tập"
      >
        <BookOpen size={17} strokeWidth={2.2} />
        <span>Nhật ký</span>
      </button>

      <button
        type="button"
        className={`nav-tab-btn ${activeTab === 'vocab' ? 'active is-vocab' : ''}`}
        onClick={() => onTabChange('vocab')}
        role="tab"
        aria-selected={activeTab === 'vocab'}
        aria-label="Sổ từ vựng"
      >
        <Languages size={17} strokeWidth={2.2} />
        <span>Sổ từ vựng</span>
        {vocabCount > 0 && (
          <span className="nav-tab-count" aria-label={`${vocabCount} từ vựng`}>
            {vocabCount}
          </span>
        )}
      </button>

      <button
        type="button"
        className={`nav-tab-btn ${activeTab === 'tasks' ? 'active is-tasks' : ''}`}
        onClick={() => onTabChange('tasks')}
        role="tab"
        aria-selected={activeTab === 'tasks'}
        aria-label={taskCount > 0 ? `Giao việc nhóm, ${badgeLabel}` : 'Giao việc nhóm'}
      >
        <Users size={17} strokeWidth={2.2} />
        <span>Giao việc nhóm</span>
        {taskCount > 0 && (
          <span
            className="nav-tab-badge"
            title={badgeLabel}
            aria-label={badgeLabel}
          >
            {badgeText}
          </span>
        )}
      </button>
    </div>
  );
}
