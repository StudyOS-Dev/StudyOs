import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  RotateCcw,
  CheckCircle2,
  Flame,
  Pencil,
  Trash2,
  Sparkles,
  MessageSquare,
  FolderOpen,
  Award,
  Layers,
  Plus,
} from 'lucide-react';
import EditDeckModal from './EditDeckModal';
import ConfirmDialog from '../common/ConfirmDialog';
import HeaderUserProfile from '../layout/HeaderUserProfile';
import AppLink from '../routing/AppLink';
import {
  fetchFlashcardDeck,
  fetchFolders,
  reviewFlashcard,
  updateFlashcardDeck,
  deleteFlashcardDeck,
} from '../../services/flashcardService';
import { getDeckTheme } from '../../utils/themes';

export default function FlashcardStudyView() {
  const { deckId } = useParams();
  const navigate = useNavigate();

  const [deck, setDeck] = useState(null);
  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isShuffled, setIsShuffled] = useState(false);
  const [shuffledOrder, setShuffledOrder] = useState([]);
  const [practiceOnly, setPracticeOnly] = useState(false);
  const [completedSession, setCompletedSession] = useState(false);
  const [savingReview, setSavingReview] = useState(false);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteDeckOpen, setDeleteDeckOpen] = useState(false);
  const [cardToDelete, setCardToDelete] = useState(null);
  const [busyDelete, setBusyDelete] = useState(false);

  const loadDeck = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [deckData, folderList] = await Promise.all([
        fetchFlashcardDeck(deckId),
        fetchFolders().catch(() => []),
      ]);
      const loadedDeck = deckData.deck || deckData;
      setDeck(loadedDeck);
      setFolders(folderList);
    } catch (err) {
      setError(err.message || 'Failed to load flashcard deck.');
    } finally {
      setLoading(false);
    }
  }, [deckId]);

  useEffect(() => {
    loadDeck();
    setCurrentIndex(0);
    setIsFlipped(false);
    setIsShuffled(false);
    setPracticeOnly(false);
    setCompletedSession(false);
  }, [loadDeck]);

  const activeCards = useMemo(() => {
    if (!deck || !Array.isArray(deck.cards)) return [];
    let base = deck.cards;

    if (practiceOnly) {
      const weak = base.filter((c) => c.status === 'needs-practice');
      if (weak.length > 0) base = weak;
    }

    if (isShuffled && shuffledOrder.length > 0) {
      const byId = new Map(base.map((c) => [c.id, c]));
      const ordered = shuffledOrder.map((id) => byId.get(id)).filter(Boolean);
      const inOrder = new Set(ordered.map((c) => c.id));
      for (const c of base) {
        if (!inOrder.has(c.id)) ordered.push(c);
      }
      return ordered;
    }

    return base;
  }, [deck, practiceOnly, isShuffled, shuffledOrder]);

  useEffect(() => {
    if (activeCards.length > 0 && currentIndex >= activeCards.length) {
      setCurrentIndex(activeCards.length - 1);
    }
  }, [activeCards.length, currentIndex]);

  const currentCard = activeCards[currentIndex] || null;
  const theme = getDeckTheme(deck?.colorTheme);

  const handleFlip = useCallback(() => {
    if (!currentCard || completedSession) return;
    setIsFlipped((prev) => !prev);
  }, [currentCard, completedSession]);

  const handlePrev = useCallback(() => {
    if (activeCards.length === 0) return;
    setCompletedSession(false);
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : 0));
  }, [activeCards.length]);

  const handleNext = useCallback(() => {
    if (activeCards.length === 0) return;
    setIsFlipped(false);
    if (currentIndex + 1 >= activeCards.length) {
      setCompletedSession(true);
    } else {
      setCurrentIndex((prev) => prev + 1);
    }
  }, [activeCards.length, currentIndex]);

  const handleToggleShuffle = () => {
    if (!deck || !Array.isArray(deck.cards)) return;
    if (!isShuffled) {
      const ids = activeCards.map((c) => c.id);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      setShuffledOrder(ids);
      setIsShuffled(true);
    } else {
      setIsShuffled(false);
      setShuffledOrder([]);
    }
    setCurrentIndex(0);
    setIsFlipped(false);
    setCompletedSession(false);
  };

  const handleRestart = () => {
    setCurrentIndex(0);
    setIsFlipped(false);
    setCompletedSession(false);
  };

  const handleTogglePracticeFilter = () => {
    setPracticeOnly((prev) => !prev);
    setCurrentIndex(0);
    setIsFlipped(false);
    setCompletedSession(false);
  };

  const handleMarkCard = async (status) => {
    if (!deck || !currentCard || savingReview) return;
    setSavingReview(true);
    try {
      const res = await reviewFlashcard(deck.id, currentCard.id, status);
      if (res && res.deck) {
        setDeck(res.deck);
      }
      setIsFlipped(false);
      if (currentIndex + 1 >= activeCards.length) {
        setCompletedSession(true);
      } else {
        setCurrentIndex((prev) => prev + 1);
      }
    } catch (err) {
      setError(err.message || 'Failed to save card progress.');
    } finally {
      setSavingReview(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (editModalOpen || deleteDeckOpen || Boolean(cardToDelete)) return;
      const tag = (e.target && e.target.tagName) || '';
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || e.target?.isContentEditable) {
        return;
      }

      if (e.code === 'Space' || e.key === ' ') {
        if (tag === 'BUTTON' || tag === 'A') return;
        e.preventDefault();
        handleFlip();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editModalOpen, deleteDeckOpen, cardToDelete, handleFlip, handlePrev, handleNext]);

  const handleDeleteCurrentCard = async () => {
    if (!deck || !cardToDelete || busyDelete) return;
    setBusyDelete(true);
    try {
      const remaining = (deck.cards || []).filter((c) => c.id !== cardToDelete.id);
      const res = await updateFlashcardDeck(deck.id, { cards: remaining });
      setDeck(res.deck || res);
      setCardToDelete(null);
      setIsFlipped(false);
    } catch (err) {
      setError(err.message || 'Failed to delete flashcard.');
      setCardToDelete(null);
    } finally {
      setBusyDelete(false);
    }
  };

  const handleDeleteDeck = async () => {
    if (!deck || busyDelete) return;
    setBusyDelete(true);
    try {
      await deleteFlashcardDeck(deck.id);
      navigate('/flashcards.html', { replace: true });
    } catch (err) {
      setError(err.message || 'Failed to delete deck.');
      setDeleteDeckOpen(false);
      setBusyDelete(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0b1326] text-[#dae2fd] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-2xl space-y-6">
          <div className="h-8 w-48 rounded-xl bg-[#171f33] animate-pulse" />
          <div className="h-[360px] rounded-3xl bg-[#171f33] border border-[#434656]/40 animate-pulse" />
          <div className="h-12 w-full rounded-2xl bg-[#171f33] animate-pulse" />
        </div>
      </div>
    );
  }

  if (error && !deck) {
    return (
      <div className="min-h-screen bg-[#0b1326] text-[#dae2fd] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#131b2e] border border-[#ffb4ab]/30 p-8 text-center space-y-4">
          <h1 className="font-display text-xl font-bold text-[#ffb4ab]">Unable to Open Deck</h1>
          <p className="text-sm text-[#c4c5d9]">{error}</p>
          <button
            type="button"
            onClick={() => navigate('/flashcards.html')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#2e5bff] text-white text-sm font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Library</span>
          </button>
        </div>
      </div>
    );
  }

  const totalInView = activeCards.length;
  const positionPercent =
    totalInView > 0
      ? Math.round(((completedSession ? totalInView : currentIndex + 1) / totalInView) * 100)
      : 0;

  return (
    <div className="min-h-screen bg-[#0b1326] text-[#dae2fd] flex flex-col relative overflow-x-hidden">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[680px] h-[420px] rounded-full bg-[#2e5bff]/12 blur-[130px]" />
      </div>

      {/* Top Navigation Bar (aligns height h-16 and top-right User Profile) */}
      <header className="relative z-20 border-b border-[#434656]/30 bg-[#0b1326]/85 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/flashcards.html')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#171f33] hover:bg-[#222a3d] text-xs sm:text-sm font-semibold text-[#dae2fd] border border-[#434656]/40 transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Back to Library</span>
              <span className="sm:hidden">Library</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display text-sm sm:text-base font-bold text-[#dae2fd] truncate">
                  {deck?.title}
                </h1>
                <span
                  className={`hidden md:inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${theme.pillBg}`}
                >
                  {deck?.subject || 'General'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-[#8e90a2]">
                <span>{deck?.knownCount || 0} learned</span>
                <span>•</span>
                <span className="text-amber-300">
                  {deck?.needsPracticeCount || 0} need practice
                </span>
                {deck?.folderId && (
                  <>
                    <span className="hidden sm:inline">•</span>
                    <AppLink
                      to="folder"
                      query={{ id: deck.folderId }}
                      className="hidden sm:inline-flex items-center gap-1 text-[#b8c3ff] hover:underline"
                    >
                      {deck.conversationId ? (
                        <MessageSquare className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <FolderOpen className="w-3 h-3" aria-hidden="true" />
                      )}
                      <span>{deck.folderName || 'Source Folder'}</span>
                    </AppLink>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setEditModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#171f33] hover:bg-[#222a3d] text-xs font-semibold text-[#c4c5d9] hover:text-white border border-[#434656]/40 transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Edit Cards</span>
            </button>

            <button
              type="button"
              onClick={() => setDeleteDeckOpen(true)}
              aria-label="Delete deck"
              className="p-2 rounded-xl bg-[#171f33] hover:bg-[#93000a]/40 text-[#c4c5d9] hover:text-[#ffb4ab] border border-[#434656]/40 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => navigate('/flashcards.html')}
              className="hidden md:inline-flex items-center px-3 py-2 rounded-xl text-xs font-semibold text-[#8e90a2] hover:text-white hover:bg-[#171f33] transition-colors cursor-pointer"
            >
              Exit Study Mode
            </button>

            <div className="pl-1 border-l border-[#434656]/30">
              <HeaderUserProfile compact />
            </div>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex flex-col justify-center max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-[#93000a]/25 border border-[#ffb4ab]/40 px-4 py-3 text-xs text-[#ffdad6]"
          >
            {error}
          </div>
        )}

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="font-display text-lg sm:text-xl font-extrabold text-[#dae2fd]">
                {totalInView > 0
                  ? `${completedSession ? totalInView : currentIndex + 1} / ${totalInView}`
                  : '0 / 0'}
              </span>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#171f33] border border-[#434656]/40 text-[#c4c5d9]">
                {deck?.progressPercent || 0}% mastered
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(deck?.needsPracticeCount || 0) > 0 && (
                <button
                  type="button"
                  aria-pressed={practiceOnly}
                  onClick={handleTogglePracticeFilter}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    practiceOnly
                      ? 'bg-amber-500/20 text-amber-200 border-amber-400/50 shadow-sm'
                      : 'bg-[#171f33] text-[#c4c5d9] hover:text-white border-[#434656]/40'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  <span>Needs Practice ({deck.needsPracticeCount})</span>
                </button>
              )}

              <button
                type="button"
                aria-pressed={isShuffled}
                onClick={handleToggleShuffle}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  isShuffled
                    ? 'bg-[#2e5bff]/25 text-[#b8c3ff] border-[#2e5bff]/50'
                    : 'bg-[#171f33] text-[#c4c5d9] hover:text-white border-[#434656]/40'
                }`}
              >
                <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isShuffled ? 'Shuffled' : 'Shuffle'}</span>
              </button>

              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#171f33] hover:bg-[#222a3d] text-xs font-semibold text-[#c4c5d9] hover:text-white border border-[#434656]/40 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Restart</span>
              </button>
            </div>
          </div>

          <div className="h-2.5 w-full rounded-full bg-[#171f33] border border-[#434656]/30 overflow-hidden">
            <div
              className={`h-full rounded-full bg-gradient-to-r ${theme.cardGradient} transition-all duration-500`}
              style={{ width: `${positionPercent}%` }}
            />
          </div>
        </section>

        {totalInView === 0 ? (
          <div className="rounded-3xl bg-[#131b2e]/90 border border-dashed border-[#434656]/60 p-10 text-center space-y-4">
            <Layers className="w-10 h-10 text-[#b8c3ff] mx-auto" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-[#dae2fd]">
              This deck has no flashcards yet
            </h2>
            <p className="text-sm text-[#c4c5d9]">Add flashcards to start studying.</p>
            <button
              type="button"
              onClick={() => setEditModalOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#2e5bff] text-white text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Flashcards</span>
            </button>
          </div>
        ) : completedSession ? (
          <section className="rounded-3xl bg-[#131b2e]/95 border border-[#434656]/45 p-8 sm:p-12 text-center shadow-2xl space-y-6">
            <div
              className={`w-16 h-16 rounded-3xl bg-gradient-to-br ${theme.cardGradient} flex items-center justify-center text-white mx-auto shadow-xl`}
            >
              <Award className="w-8 h-8" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#dae2fd]">
                Deck Round Complete!
              </h2>
              <p className="text-sm text-[#c4c5d9]">
                You reviewed all {totalInView} {totalInView === 1 ? 'card' : 'cards'} in{' '}
                <span className="font-semibold text-white">{deck?.title}</span>.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
              <div className="rounded-2xl bg-[#171f33] border border-[#434656]/30 p-3">
                <p className="text-[11px] text-[#8e90a2]">Known</p>
                <p className="font-display text-xl font-extrabold text-[#6ee7b7]">
                  {deck?.knownCount || 0}
                </p>
              </div>
              <div className="rounded-2xl bg-[#171f33] border border-[#434656]/30 p-3">
                <p className="text-[11px] text-[#8e90a2]">Need Practice</p>
                <p className="font-display text-xl font-extrabold text-[#fcd34d]">
                  {deck?.needsPracticeCount || 0}
                </p>
              </div>
              <div className="rounded-2xl bg-[#171f33] border border-[#434656]/30 p-3">
                <p className="text-[11px] text-[#8e90a2]">Mastery</p>
                <p className="font-display text-xl font-extrabold text-[#b8c3ff]">
                  {deck?.progressPercent || 0}%
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {(deck?.needsPracticeCount || 0) > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPracticeOnly(true);
                    setCurrentIndex(0);
                    setIsFlipped(false);
                    setCompletedSession(false);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-[#f59e0b] to-[#ff6b4a] text-white text-sm font-bold shadow-lg cursor-pointer"
                >
                  <Flame className="w-4 h-4" aria-hidden="true" />
                  <span>Study Needs Practice ({deck.needsPracticeCount})</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#2e5bff] hover:bg-[#1e48e6] text-white text-sm font-bold shadow-lg cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Restart Deck</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/flashcards.html')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#171f33] hover:bg-[#222a3d] text-[#dae2fd] border border-[#434656]/40 text-sm font-semibold cursor-pointer"
              >
                <span>Back to Library</span>
              </button>
            </div>
          </section>
        ) : (
          <>
            <div className="relative pt-2 pb-4">
              <div
                aria-hidden="true"
                className="hidden sm:block absolute inset-x-8 -bottom-0.5 h-10 rounded-3xl bg-[#171f33]/70 border border-[#434656]/30 scale-[0.94]"
              />
              <div
                aria-hidden="true"
                className="hidden sm:block absolute inset-x-4 bottom-2 h-10 rounded-3xl bg-[#1d263e]/80 border border-[#434656]/35 scale-[0.97]"
              />

              <div className="flashcard-scene relative w-full min-h-[340px] sm:min-h-[390px]">
                <div className="absolute top-6 right-6 sm:top-8 sm:right-8 z-20 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditModalOpen(true)}
                    aria-label="Edit flashcard"
                    className={`p-2 rounded-xl transition-colors cursor-pointer ${
                      isFlipped
                        ? 'bg-[#222a3d] hover:bg-[#2d3449] text-[#c4c5d9] hover:text-white'
                        : 'bg-black/20 hover:bg-black/40 text-white/90'
                    }`}
                  >
                    <Pencil className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardToDelete(currentCard)}
                    aria-label="Delete this flashcard"
                    className={`p-2 rounded-xl transition-colors cursor-pointer ${
                      isFlipped
                        ? 'bg-[#222a3d] hover:bg-[#e11d48] text-[#c4c5d9] hover:text-white'
                        : 'bg-black/20 hover:bg-[#e11d48] text-white/90'
                    }`}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  aria-pressed={isFlipped}
                  aria-label={
                    isFlipped
                      ? `Answer: ${currentCard.answer}. Click or press Space to flip to question.`
                      : `Question: ${currentCard.question}. Click or press Space to reveal answer.`
                  }
                  onClick={handleFlip}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleFlip();
                    }
                  }}
                  className={`flashcard-inner block text-left w-full cursor-pointer select-none min-h-[340px] sm:min-h-[390px] rounded-[28px] ${
                    isFlipped ? 'is-flipped' : ''
                  }`}
                >
                  <div
                    className={`flashcard-face flashcard-face-front rounded-[28px] bg-gradient-to-br ${theme.cardGradient} ${theme.glow} p-6 sm:p-10 flex flex-col justify-between text-white border border-white/20 overflow-hidden`}
                  >
                    <div
                      aria-hidden="true"
                      className="absolute -right-14 -top-14 w-48 h-48 rounded-full bg-white/15 blur-md pointer-events-none"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute -left-12 -bottom-12 w-40 h-40 rounded-full bg-black/15 blur-md pointer-events-none"
                    />

                    <div className="relative z-10 flex items-center justify-between gap-2 pr-20">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-3 py-1 rounded-full bg-black/25 backdrop-blur-md text-xs font-bold border border-white/20">
                          Question • {currentIndex + 1}/{totalInView}
                        </span>
                        {currentCard.status === 'known' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-400/25 text-emerald-100 text-xs font-bold border border-emerald-200/30">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Known
                          </span>
                        )}
                        {currentCard.status === 'needs-practice' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/25 text-amber-100 text-xs font-bold border border-amber-200/30">
                            <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                            Needs Practice
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="relative z-10 my-auto py-6 text-center max-w-2xl mx-auto">
                      <p className="font-display text-xl sm:text-2xl md:text-3xl font-bold leading-snug text-white drop-shadow-sm whitespace-pre-wrap">
                        {currentCard.question}
                      </p>
                    </div>

                    <div className="relative z-10 flex items-center justify-center gap-2 text-xs font-semibold text-white/85">
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                      <span>Click card or press Space to reveal answer</span>
                    </div>
                  </div>

                  <div className="flashcard-face flashcard-face-back rounded-[28px] bg-[#171f33] border-2 border-[#b8c3ff]/35 shadow-[0_24px_60px_-15px_rgba(46,91,255,0.35)] p-6 sm:p-10 flex flex-col justify-between text-[#dae2fd] overflow-hidden">
                    <div
                      aria-hidden="true"
                      className={`absolute top-0 inset-x-0 h-2 bg-gradient-to-r ${theme.cardGradient}`}
                    />

                    <div className="flex items-center justify-between gap-2 pt-1 pr-20">
                      <span className={`px-3 py-1 rounded-full text-xs font-bold border ${theme.pillBg}`}>
                        Answer • {currentIndex + 1}/{totalInView}
                      </span>
                    </div>

                    <div className="my-auto py-6 text-center max-w-2xl mx-auto">
                      <p className="text-base sm:text-lg md:text-xl font-medium leading-relaxed text-[#dae2fd] whitespace-pre-wrap">
                        {currentCard.answer}
                      </p>
                    </div>

                    <div className="flex items-center justify-center gap-2 text-xs font-medium text-[#8e90a2]">
                      <span>Click card or press Space to see question</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <section className="space-y-4">
              <div
                className={`grid grid-cols-1 sm:grid-cols-2 gap-3 transition-all duration-300 ${
                  isFlipped
                    ? 'opacity-100 translate-y-0'
                    : 'opacity-50 pointer-events-none sm:opacity-60'
                }`}
              >
                <button
                  type="button"
                  disabled={!isFlipped || savingReview}
                  onClick={() => handleMarkCard('needs-practice')}
                  className="py-3.5 px-5 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-400/40 hover:border-amber-300 font-semibold text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:cursor-not-allowed active:scale-[0.98]"
                >
                  <Flame className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  <span>Need More Practice</span>
                </button>

                <button
                  type="button"
                  disabled={!isFlipped || savingReview}
                  onClick={() => handleMarkCard('known')}
                  className="py-3.5 px-5 rounded-2xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/40 hover:border-emerald-300 font-semibold text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:cursor-not-allowed active:scale-[0.98]"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                  <span>I Know This</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    handlePrev();
                  }}
                  disabled={currentIndex === 0}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#171f33] hover:bg-[#222a3d] text-sm font-semibold text-[#dae2fd] border border-[#434656]/40 disabled:opacity-35 disabled:cursor-not-allowed transition-all cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Previous</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    handleFlip();
                  }}
                  className="px-6 py-3 rounded-2xl bg-[#222a3d] hover:bg-[#2d3449] text-xs sm:text-sm font-bold text-[#b8c3ff] border border-[#434656]/50 transition-all cursor-pointer"
                >
                  {isFlipped ? 'Show Question' : 'Reveal Answer'}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    handleNext();
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#2e5bff] hover:bg-[#1e48e6] text-sm font-semibold text-white shadow-lg transition-all cursor-pointer"
                >
                  <span>{currentIndex + 1 >= totalInView ? 'Finish' : 'Next'}</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-[#8e90a2] pt-2">
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="px-2 py-0.5 rounded-md bg-[#171f33] border border-[#434656]/50 text-[#c4c5d9] font-mono text-[10px]">
                    Space
                  </kbd>
                  <span>Flip card</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="px-2 py-0.5 rounded-md bg-[#171f33] border border-[#434656]/50 text-[#c4c5d9] font-mono text-[10px]">
                    ←
                  </kbd>
                  <span>Previous</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="px-2 py-0.5 rounded-md bg-[#171f33] border border-[#434656]/50 text-[#c4c5d9] font-mono text-[10px]">
                    →
                  </kbd>
                  <span>Next</span>
                </span>
              </div>
            </section>
          </>
        )}
      </main>

      <EditDeckModal
        open={editModalOpen}
        deck={deck}
        folders={folders}
        includeCards={true}
        onClose={() => setEditModalOpen(false)}
        onUpdated={(updated) => {
          setDeck(updated);
          setEditModalOpen(false);
        }}
      />

      <ConfirmDialog
        open={Boolean(cardToDelete)}
        title="Delete Flashcard?"
        message="Are you sure you want to remove this flashcard from the deck? This cannot be undone."
        confirmLabel="Delete Card"
        busy={busyDelete}
        onConfirm={handleDeleteCurrentCard}
        onClose={() => setCardToDelete(null)}
      />

      <ConfirmDialog
        open={deleteDeckOpen}
        title="Delete Entire Deck?"
        message={`Delete "${deck?.title || ''}" and all ${deck?.cardCount || 0} flashcards in it? Your notes and chat conversations will remain untouched.`}
        confirmLabel="Delete Deck"
        busy={busyDelete}
        onConfirm={handleDeleteDeck}
        onClose={() => setDeleteDeckOpen(false)}
      />
    </div>
  );
}
