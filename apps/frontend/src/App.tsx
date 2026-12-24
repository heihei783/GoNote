import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { I18nProvider } from './i18n/I18nContext';
import { AuthProvider } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import ProtectedRoute from './components/ProtectedRoute';
import Dashboard from './components/Dashboard';
import CreateNote from './components/CreateNote';
import NoteDetail from './components/NoteDetail';
import PinnedNotes from './components/PinnedNotes';
import Folders from './components/Folders';
import FolderDetail from './components/FolderDetail';
import Tags from './components/Tags';
import Settings from './components/Settings';
import Layout from './components/Layout';

const Ledger = lazy(() => import('./components/Ledger'));
const AiAdvisor = lazy(() => import('./components/AiAdvisor'));

function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <NotificationProvider>
          <Toaster
            position="bottom-center"
            containerStyle={{
              bottom: 'calc(env(safe-area-inset-bottom) + 92px)',
            }}
            toastOptions={{
              duration: 2400,
              style: {
                background: 'rgba(27, 22, 60, 0.92)',
                color: '#f8fafc',
                border: '1px solid rgba(167, 139, 250, 0.32)',
                backdropFilter: 'blur(14px)',
                borderRadius: '16px',
                fontSize: '13px',
                padding: '10px 16px',
                boxShadow: '0 12px 32px rgba(10, 8, 28, 0.45)',
              },
              success: {
                iconTheme: { primary: '#67E8F9', secondary: '#1B163C' },
              },
              error: {
                iconTheme: { primary: '#FB7185', secondary: '#1B163C' },
              },
            }}
          />
          <Router>
            <Routes>
              {/* Local-first workspace: open directly into Ledger without login */}
              <Route element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }>
                <Route path="/" element={<Navigate to="/ledger" replace />} />
                <Route path="/ledger" element={<Suspense fallback={null}><Ledger /></Suspense>} />
                <Route path="/ai" element={<Suspense fallback={null}><AiAdvisor /></Suspense>} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/create" element={<CreateNote />} />
                <Route path="/notes/:id" element={<NoteDetail />} />
                <Route path="/pinned" element={<PinnedNotes />} />
                <Route path="/folders" element={<Folders />} />
                <Route path="/folders/:id" element={<FolderDetail />} />
                <Route path="/tags" element={<Tags />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="*" element={<Navigate to="/ledger" replace />} />
              </Route>
            </Routes>
          </Router>
        </NotificationProvider>
      </AuthProvider>
    </I18nProvider>
  );
}

export default App;
