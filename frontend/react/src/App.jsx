import { useEffect } from 'react';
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
import Notes from './pages/Notes';
import Flashcards from './pages/Flashcards';
import FlashcardStudyView from './components/flashcards/FlashcardStudyView';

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
          <Route path="/notes" element={<Notes />} />
          <Route path="/notes.html" element={<Notes />} />
          <Route path="/flashcards" element={<Flashcards />} />
          <Route path="/flashcards.html" element={<Flashcards />} />
          <Route path="/flashcards/study/:deckId" element={<FlashcardStudyView />} />
          <Route path="*" element={<Navigate to="/flashcards.html" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
