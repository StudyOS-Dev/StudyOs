import { lazy, Suspense, useEffect } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Login from './pages/Login';
import Signup from './pages/Signup';
import VerifyEmail from './pages/VerifyEmail';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Notes from './pages/Notes';
import Flashcards from './pages/Flashcards';
import NotFound from './pages/NotFound';
import FlashcardStudyView from './components/flashcards/FlashcardStudyView';
import ProtectedRoute from './components/routing/ProtectedRoute';
import { RouteAuthLoading } from './components/routing/RouteRedirect';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Library = lazy(() => import('./pages/Library'));
const FolderChat = lazy(() => import('./pages/FolderChat'));
const FolderNotes = lazy(() => import('./pages/FolderNotes'));
const FolderResources = lazy(() => import('./pages/FolderResources'));
const FolderFlashcards = lazy(() => import('./pages/FolderFlashcards'));

const DevShellPlayground = import.meta.env.DEV
  ? lazy(() => import('./pages/DevShellPlayground'))
  : null;
const DevChatRenderPlayground = import.meta.env.DEV
  ? lazy(() => import('./pages/DevChatRenderPlayground'))
  : null;

function LegacyHashBridge() {
  const navigate = useNavigate();

  useEffect(() => {
    const hash = window.location.hash || '';
    const match = hash.match(/^#\/study\/([a-zA-Z0-9_-]+)/);
    if (match) {
      navigate(`/flashcards/study/${encodeURIComponent(match[1])}`, { replace: true });
    }
  }, [navigate]);

  return null;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <LegacyHashBridge />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/login.html" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/signup.html" element={<Signup />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/verify-email.html" element={<VerifyEmail />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/forgot-password.html" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/reset-password.html" element={<ResetPassword />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Suspense fallback={<RouteAuthLoading />}>
                  <Dashboard />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard.html"
            element={
              <ProtectedRoute>
                <Suspense fallback={<RouteAuthLoading />}>
                  <Dashboard />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/library"
            element={
              <ProtectedRoute>
                <Suspense fallback={<RouteAuthLoading />}>
                  <Library />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/library.html"
            element={
              <ProtectedRoute>
                <Suspense fallback={<RouteAuthLoading />}>
                  <Library />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/folder"
            element={
              <ProtectedRoute>
                <Suspense fallback={<RouteAuthLoading />}>
                  <FolderChat />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/folder.html"
            element={
              <ProtectedRoute>
                <Suspense fallback={<RouteAuthLoading />}>
                  <FolderChat />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/folder-notes"
            element={
              <ProtectedRoute>
                <Suspense fallback={<RouteAuthLoading />}>
                  <FolderNotes />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/folder-notes.html"
            element={
              <ProtectedRoute>
                <Suspense fallback={<RouteAuthLoading />}>
                  <FolderNotes />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/folder-resources"
            element={
              <ProtectedRoute>
                <Suspense fallback={<RouteAuthLoading />}>
                  <FolderResources />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/folder-resources.html"
            element={
              <ProtectedRoute>
                <Suspense fallback={<RouteAuthLoading />}>
                  <FolderResources />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/folder-flashcards"
            element={
              <ProtectedRoute>
                <Suspense fallback={<RouteAuthLoading />}>
                  <FolderFlashcards />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/folder-flashcards.html"
            element={
              <ProtectedRoute>
                <Suspense fallback={<RouteAuthLoading />}>
                  <FolderFlashcards />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/notes"
            element={
              <ProtectedRoute>
                <Notes />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notes.html"
            element={
              <ProtectedRoute>
                <Notes />
              </ProtectedRoute>
            }
          />
          <Route
            path="/flashcards"
            element={
              <ProtectedRoute>
                <Flashcards />
              </ProtectedRoute>
            }
          />
          <Route
            path="/flashcards.html"
            element={
              <ProtectedRoute>
                <Flashcards />
              </ProtectedRoute>
            }
          />
          <Route
            path="/flashcards/study/:deckId"
            element={
              <ProtectedRoute>
                <FlashcardStudyView />
              </ProtectedRoute>
            }
          />
          {import.meta.env.DEV && DevShellPlayground && (
            <Route
              path="/__dev/shell"
              element={
                <Suspense fallback={null}>
                  <DevShellPlayground />
                </Suspense>
              }
            />
          )}
          {import.meta.env.DEV && DevChatRenderPlayground && (
            <Route
              path="/__dev/chat-render"
              element={
                <Suspense fallback={null}>
                  <DevChatRenderPlayground />
                </Suspense>
              }
            />
          )}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
