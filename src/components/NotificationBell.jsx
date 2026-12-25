import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Bell, CheckCheck, BellRing, BellOff } from 'lucide-react';
import { notificationService } from '../services/notificationService';

export default function NotificationBell({
  tasks = [],
  currentUser = null,
  onSelectTask,
  variant = 'header',
  railExpanded = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [pushEnabled, setPushEnabled] = useState(notificationService.isPushEnabled());
  const [dropdownStyle, setDropdownStyle] = useState(null);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const dropdownRef = useRef(null);

  // Re-calculate notifications when tasks or user change
  useEffect(() => {
    if (currentUser) {
      const list = notificationService.getNotifications(tasks, currentUser);
      setNotifications(list);
    } else {
      setNotifications([]);
    }
  }, [tasks, currentUser]);

  useLayoutEffect(() => {
    if (!isOpen || variant !== 'rail' || typeof window === 'undefined') return undefined;

    const updatePosition = () => {
      const btn = triggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      if (vw <= 900) {
        const top = Math.max(12, Math.min(rect.bottom + 8, vh - 220));
        setDropdownStyle({
          position: 'fixed',
          top: `${Math.round(top)}px`,
          left: '12px',
          right: '12px',
          width: 'auto',
          zIndex: 1060,
        });
        return;
      }

      const dropWidth = Math.min(340, vw - 100);
      const left = Math.min(rect.right + 14, vw - dropWidth - 12);
      const top = Math.max(16, Math.min(rect.top - 40, vh - 420));
      setDropdownStyle({
        position: 'fixed',
        top: `${Math.round(top)}px`,
        left: `${Math.round(left)}px`,
        right: 'auto',
        width: `${Math.round(dropWidth)}px`,
        zIndex: 1060,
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

  // Click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (e) => {
      const insideTrigger = containerRef.current?.contains(e.target);
      const insideDropdown = dropdownRef.current?.contains(e.target);
      if (!insideTrigger && !insideDropdown) {
        setIsOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKey);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const badgeText = unreadCount > 9 ? '9+' : String(unreadCount);
  const badgeLabel = `${unreadCount} thông báo chưa đọc`;

  const handleMarkAllRead = () => {
    notificationService.markAllAsRead(notifications);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const handleItemClick = (notif) => {
    notificationService.markAsRead(notif.id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
    );
    if (notif.taskId && onSelectTask) {
      const target = tasks.find((t) => t.id === notif.taskId);
      if (target) {
        onSelectTask(target);
        setIsOpen(false);
      }
    }
  };

  const handleTogglePush = async () => {
    if (!pushEnabled) {
      const granted = await notificationService.requestPushPermission();
      setPushEnabled(granted);
    } else {
      localStorage.setItem('study_tracker_push_enabled_v1', 'false');
      setPushEnabled(false);
    }
  };

  const isRail = variant === 'rail';

  const dropdownContent = isOpen ? (
    <div
      ref={dropdownRef}
      className="notification-dropdown glass-panel"
      style={isRail ? dropdownStyle || undefined : undefined}
    >
      <div className="notification-dropdown-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <strong style={{ fontSize: '0.95rem' }}>Thông báo</strong>
          {unreadCount > 0 && (
            <span className="role-pill" style={{ background: 'rgba(244, 63, 94, 0.15)', color: '#f43f5e' }}>
              {unreadCount} mới
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          {notificationService.isPushSupported() && (
            <button
              type="button"
              className="btn btn-icon"
              style={{ width: 28, height: 28, padding: 0 }}
              onClick={handleTogglePush}
              title={pushEnabled ? 'Đã bật thông báo trình duyệt' : 'Bật thông báo trình duyệt'}
            >
              {pushEnabled ? <BellRing size={14} color="#10b981" /> : <BellOff size={14} />}
            </button>
          )}

          {unreadCount > 0 && (
            <button
              type="button"
              className="btn btn-icon"
              style={{ width: 28, height: 28, padding: 0 }}
              onClick={handleMarkAllRead}
              title="Đánh dấu tất cả đã đọc"
            >
              <CheckCheck size={16} color="#10b981" />
            </button>
          )}
        </div>
      </div>

      <div className="notification-list">
        {notifications.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '1.5rem 1rem', color: 'var(--text-muted)' }}>
            <p style={{ fontSize: '0.85rem' }}>Bạn không có thông báo mới nào!</p>
          </div>
        ) : (
          notifications.map((notif) => (
            <div
              key={notif.id}
              className={`notification-item ${!notif.isRead ? 'unread' : ''}`}
              onClick={() => handleItemClick(notif)}
            >
              <span style={{ fontSize: '1.2rem', flexShrink: 0, marginTop: '2px' }}>{notif.icon}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: notif.isRead ? 500 : 700, fontSize: '0.85rem' }}>
                  {notif.title}
                </div>
                <div className="notification-text">{notif.body}</div>
                {notif.time && (
                  <div className="notification-time">
                    {new Date(notif.time).toLocaleDateString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      day: 'numeric',
                      month: 'numeric'
                    })}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  ) : null;

  return (
    <div className={`notification-bell-container ${isRail ? 'is-rail' : ''}`} ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        className={isRail ? `rail-btn rail-tool-btn ${isOpen ? 'is-active' : ''}` : 'btn btn-icon pressable'}
        onClick={() => setIsOpen(!isOpen)}
        title={isRail ? undefined : unreadCount > 0 ? badgeLabel : 'Thông báo'}
        aria-label={unreadCount > 0 ? badgeLabel : 'Thông báo'}
        aria-expanded={isOpen}
        style={{ position: 'relative' }}
      >
        <Bell size={isRail ? 19 : 20} style={isRail ? { color: '#fbbf24' } : undefined} />
        {unreadCount > 0 && (
          <span
            className={isRail ? 'rail-notif-dot' : 'notification-badge'}
            title={badgeLabel}
            aria-label={badgeLabel}
          >
            {isRail ? '' : badgeText}
          </span>
        )}
        {isRail && railExpanded && (
          <span className="rail-item-label">
            Thông báo{unreadCount > 0 ? ` (${badgeText})` : ''}
          </span>
        )}
        {isRail && !railExpanded && (
          <span className="rail-tip" role="tooltip">
            {unreadCount > 0 ? badgeLabel : 'Thông báo'}
          </span>
        )}
      </button>

      {isRail && typeof document !== 'undefined'
        ? dropdownContent && createPortal(dropdownContent, document.body)
        : dropdownContent}
    </div>
  );
}
