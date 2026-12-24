import React, { useState } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { DialogProvider } from './context/DialogContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { SchedulePage } from './pages/SchedulePage';
import { AttendancePage } from './pages/AttendancePage';
import { FeesPage } from './pages/FeesPage';
import { ParentsPage } from './pages/ParentsPage';
import { TestsPage } from './pages/TestsPage';
import { NoticesPage } from './pages/NoticesPage';
import { NotesPage } from './pages/NotesPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminPage } from './types/database';

const DashboardRouter: React.FC = () => {
  const { session, profile, loading } = useAuth();
  const [activePage, setActivePage] = useState<AdminPage>('overview');

  if (loading) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-main)]">
        <div className="mb-4 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-1 shadow-lg">
          <img src={`${import.meta.env.BASE_URL}logo.png`} alt="ATC Logo" className="h-full w-full scale-110 object-contain" />
        </div>
        <span className="h-6 w-6 animate-spin rounded-full border-[3px] border-[#8E7CF0]/30 border-t-[#8E7CF0]" />
      </div>
    );
  }

  if (!session || !profile || profile.role !== 'admin') {
    return <LoginPage />;
  }

  return (
    <Layout activePage={activePage} onNavigate={setActivePage}>
      {activePage === 'overview' && <OverviewPage onNavigate={setActivePage} />}
      {activePage === 'schedule' && <SchedulePage />}
      {activePage === 'attendance' && <AttendancePage />}
      {activePage === 'fees' && <FeesPage />}
      {activePage === 'parents' && <ParentsPage />}
      {activePage === 'tests' && <TestsPage />}
      {activePage === 'notices' && <NoticesPage />}
      {activePage === 'notes' && <NotesPage />}
      {activePage === 'notifications' && <NotificationsPage onNavigate={setActivePage} />}
      {activePage === 'settings' && <SettingsPage />}
    </Layout>
  );
};

export const App: React.FC = () => (
  <ThemeProvider>
    <DialogProvider>
      <AuthProvider>
        <DashboardRouter />
      </AuthProvider>
    </DialogProvider>
  </ThemeProvider>
);

export default App;
