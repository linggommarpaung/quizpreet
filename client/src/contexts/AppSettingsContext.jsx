// client/src/contexts/AppSettingsContext.jsx
// Menyediakan status real-time kontrol sistem (Maintenance, Pendaftaran Baru, Chat Global) ke seluruh aplikasi.

import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import {
  DEFAULT_SYSTEM_CONTROLS,
  subscribeSystemControls,
  updateSystemControl as persistSystemControl,
} from '../services/appSettingsService';
import { useAuth } from './AuthContext';

const AppSettingsContext = createContext({
  ...DEFAULT_SYSTEM_CONTROLS,
  settingsLoading: true,
  controls: DEFAULT_SYSTEM_CONTROLS,
  updateControl: async () => {},
});

// eslint-disable-next-line react-refresh/only-export-components
export const useAppSettings = () => useContext(AppSettingsContext);

export const AppSettingsProvider = ({ children }) => {
  const { currentUser } = useAuth() || {};
  const [controls, setControls] = useState(DEFAULT_SYSTEM_CONTROLS);
  const [settingsLoading, setSettingsLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = subscribeSystemControls(
      (nextControls) => {
        setControls(nextControls);
        setSettingsLoading(false);
      },
      () => {
        setSettingsLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const updateControl = useCallback(
    async (key, value) => {
      await persistSystemControl({
        key,
        value,
        adminUser: currentUser,
      });
    },
    [currentUser]
  );

  const value = useMemo(
    () => ({
      controls,
      settingsLoading,
      maintenanceMode: Boolean(controls.maintenanceMode),
      allowRegistration: Boolean(controls.allowRegistration),
      forumDiskusi: Boolean(controls.forumDiskusi),
      updateControl,
    }),
    [controls, settingsLoading, updateControl]
  );

  return <AppSettingsContext.Provider value={value}>{children}</AppSettingsContext.Provider>;
};
