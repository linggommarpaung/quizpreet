import React, { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import Spinner from './components/ui/Spinner';
import MaintenanceScreen from './components/ui/MaintenanceScreen';
import { useAuth } from './contexts/AuthContext';
import { useAppSettings } from './contexts/AppSettingsContext';

function App() {
  const location = useLocation();
  const { currentUser } = useAuth() || {};
  const { maintenanceMode, settingsLoading } = useAppSettings() || {};

  const isAdmin = currentUser?.role === 'admin';
  const isAuthRoute = location.pathname === '/auth';
  const shouldLockForMaintenance = Boolean(maintenanceMode && !isAdmin && !isAuthRoute);

  if (settingsLoading && !isAdmin && !isAuthRoute) {
    return (
      <>
        <Toaster position="top-center" reverseOrder={false} />
        <Spinner />
      </>
    );
  }

  return (
    <>
      <Toaster position="top-center" reverseOrder={false} />
      {shouldLockForMaintenance ? (
        <MaintenanceScreen />
      ) : (
        <Suspense fallback={<Spinner />}>
          <Outlet />
        </Suspense>
      )}
    </>
  );
}

export default App;
