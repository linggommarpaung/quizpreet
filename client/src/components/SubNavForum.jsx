// client/src/components/SubNavForum.jsx
import React from 'react';
import { FaBookOpen, FaComments } from 'react-icons/fa6';
import styles from './SubNavForum.module.css';
import { useSocket } from '../contexts/SocketContext';

const SubNavForum = ({ activeTab, setActiveTab, disabled }) => {
  const { totalUnreadCount } = useSocket();
  return (
    <nav
      className={`${styles.tabNavContainer} ${disabled ? styles.navDisabled : ''}`}
      aria-label="Navigasi materi dan chat"
    >
      <button
        type="button"
        className={`${styles.tabBtn} ${activeTab === 'materi' ? styles.activeTab : ''}`}
        onClick={() => !disabled && setActiveTab('materi')}
        disabled={disabled}
        aria-current={activeTab === 'materi' ? 'page' : undefined}
      >
        <FaBookOpen size={15} aria-hidden="true" />
        <span>Materi</span>
      </button>
      <button
        type="button"
        className={`${styles.tabBtn} ${activeTab === 'chat' ? styles.activeTab : ''} ${styles.relativeBtn}`}
        onClick={() => !disabled && setActiveTab('chat')}
        disabled={disabled}
        aria-current={activeTab === 'chat' ? 'page' : undefined}
      >
        <FaComments size={15} aria-hidden="true" />
        <span>Chat</span>
        {totalUnreadCount > 0 && (
          <span className={styles.globalRedBadgeNotif}>
            {totalUnreadCount}
          </span>
        )}
      </button>
    </nav>
  );
};

export default SubNavForum;
