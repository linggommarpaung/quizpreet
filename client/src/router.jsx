import React, { lazy } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext.jsx';
import { AppSettingsProvider } from './contexts/AppSettingsContext.jsx';
import { GDPRProvider } from './contexts/GDPRContext.jsx';
import { SocketProvider } from './contexts/SocketContext';
import App from './App.jsx';
import Spinner from './components/ui/Spinner';
import MainLayout from './components/ui/MainLayout';
import AdminLayout from './components/AdminLayout';

// Eagerly import primary bottom-navigation tabs so switching is instant with no loading flash
import DailyPathDashboard from './pages/DailyPathDashboard';
import ForumPage from './pages/ForumPage';
import ChatPage from './pages/ChatPage';
import LeaderboardPage from './pages/LeaderboardPage';
import QuizPage from './pages/QuizPage';
import ProfilePage from './pages/ProfilePage';
import LobbyGroupPage from './pages/LobbyGroupPage';

// Lazy load secondary & admin page components
const IndexPage = lazy(() => import('./pages/IndexPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const QuizLobby = lazy(() => import('./pages/QuizLobby'));
const VerificationPage = lazy(() => import('./pages/VerificationPage'));
const TokoPage = lazy(() => import('./pages/TokoPage'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdministratorPage = lazy(() => import('./pages/admin/AdministratorPage'));
const QuizListPage = lazy(() => import('./pages/admin/QuizListPage'));
const EditThemePage = lazy(() => import('./pages/EditThemePage'));
const AddThemePage = lazy(() => import('./pages/AddThemePage'));
const EditQuestionPage = lazy(() => import('./pages/EditQuestionPage'));
const SettingsPage = lazy(() => import('./pages/admin/SettingsPage'));
const MaterialPage = lazy(() => import('./pages/MaterialPage'));
const MateriListPage = lazy(() => import('./pages/admin/MateriListPage'));
const MateriSubjectPage = lazy(() => import('./pages/admin/MateriSubjectPage'));
const MateriEditorPage = lazy(() => import('./pages/admin/MateriEditorPage'));
const MateriMediaPage = lazy(() => import('./pages/admin/MateriMediaPage'));
const QuizPackagePage = lazy(() => import('./pages/admin/QuizPackagePage'));
const QuizEditorPage = lazy(() => import('./pages/admin/QuizEditorPage'));
const QuizMediaPage = lazy(() => import('./pages/admin/QuizMediaPage'));

// A wrapper component to provide auth and GDPR context to the app
const Root = () => (
  <AuthProvider>
    <AppSettingsProvider>
      <GDPRProvider>
        <SocketProvider>
          <App />
        </SocketProvider>
      </GDPRProvider>
    </AppSettingsProvider>
  </AuthProvider>
);

// Wrapper to protect routes that require authentication
const RequireAuth = ({ children }) => {
  const { currentUser, isEmailVerified, loading } = useAuth();
  if (loading) {
    return <Spinner />;
  }
  if (!currentUser) {
    return <Navigate to="/auth" />;
  }
  if (!isEmailVerified) {
    return <Navigate to="/verify-email" />;
  }
  return children;
};

// Wrapper to redirect authenticated & verified users from public pages
const RedirectIfAuth = ({ children }) => {
  const { currentUser, isEmailVerified, loading } = useAuth();
  if (loading) {
    return <Spinner />;
  }
  if (currentUser && isEmailVerified) {
    return <Navigate to="/dashboard" />;
  }
  return children;
};

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Root />,
    children: [
      {
        index: true,
        element: (
          <RedirectIfAuth>
            <IndexPage />
          </RedirectIfAuth>
        ),
      },
      {
        path: 'auth',
        element: (
          <RedirectIfAuth>
            <AuthPage />
          </RedirectIfAuth>
        ),
      },
      {
        path: 'verify-email',
        element: <VerificationPage />,
      },
      // Persistent MainLayout route so the glass bottom nav never unmounts & pill glides smoothly
      {
        element: (
          <RequireAuth>
            <MainLayout />
          </RequireAuth>
        ),
        children: [
          { path: 'dashboard', element: <DailyPathDashboard /> },
          { path: 'forum', element: <ForumPage /> },
          { path: 'belajar', element: <ForumPage /> },
          { path: 'chat', element: <ChatPage /> },
          { path: 'toko', element: <TokoPage /> },
          { path: 'leaderboard', element: <LeaderboardPage /> },
          { path: 'quiz', element: <QuizPage /> },
          { path: 'profile', element: <ProfilePage /> },
          { path: 'profile/:userId', element: <ProfilePage /> },
          { path: 'contest/1v1', element: <QuizLobby /> },
          { path: 'contest/1v1/lobby/:lobbyId', element: <QuizLobby /> },
          { path: 'contest/group', element: <LobbyGroupPage /> },
          { path: 'contest/group/lobby/:roomId', element: <LobbyGroupPage /> },
          { path: 'materi/:topicId', element: <MaterialPage /> },
        ],
      },
      {
        path: 'admin',
        element: (
          <RequireAuth>
            <AdminLayout />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <AdminDashboard /> },
          { path: 'administrator', element: <AdministratorPage /> },
          { path: 'quiz', element: <QuizListPage /> },
          { path: 'quiz/add-theme', element: <AddThemePage /> },
          {
            path: 'quiz/edit-theme/:themeId',
            element: <EditThemePage />,
          },
          {
            path: 'quiz/edit-question/:themeId/:unitId/:questionId',
            element: <EditQuestionPage />,
          },
          { path: 'quiz/:mapelId/:paketId', element: <QuizPackagePage /> },
          { path: 'quiz/:mapelId/:paketId/baru', element: <QuizEditorPage /> },
          { path: 'quiz/:mapelId/:paketId/media', element: <QuizMediaPage /> },
          { path: 'quiz/:mapelId/:paketId/:quizDocId/edit', element: <QuizEditorPage /> },
          { path: 'setting', element: <SettingsPage /> },
          { path: 'materi', element: <MateriListPage /> },
          { path: 'materi/:mapelId/:babId', element: <MateriSubjectPage /> },
          { path: 'materi/:mapelId/:babId/baru', element: <MateriEditorPage /> },
          { path: 'materi/:mapelId/:babId/media', element: <MateriMediaPage /> },
          { path: 'materi/:mapelId/:babId/:materiId/edit', element: <MateriEditorPage /> },
          { path: 'materi/:subjectId', element: <MateriListPage /> },
        ],
      },
      { path: '*', element: <Navigate to="/" /> },
    ],
  },
]);
