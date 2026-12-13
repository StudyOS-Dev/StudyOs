import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Layers,
  BookOpen,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  SlidersHorizontal,
  Wand2,
  X,
} from 'lucide-react';
import Sidebar from '../components/layout/Sidebar';
import AppHeader from '../components/layout/AppHeader';
import DeckCard from '../components/flashcards/DeckCard';
import CreateDeckModal from '../components/flashcards/CreateDeckModal';
import EditDeckModal from '../components/flashcards/EditDeckModal';
import ConfirmDialog from '../components/common/ConfirmDialog';
import AppLink from '../components/routing/AppLink';
import {
  fetchFlashcardsLibrary,
  fetchFolders,
  deleteFlashcardDeck,
} from '../services/flashcardService';

export default function Flashcards() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [decks, setDecks] = useState([]);
  const [stats, setStats] = useState({
    totalDecks: 0,
    totalCards: 0,
    learnedCards: 0,
    needsPracticeCards: 0,
  });
  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('all');
  const [selectedFolder, setSelectedFolder] = useState(
    () => searchParams.get('folderId') || 'all'
  );
  const [onlyNeedsPractice, setOnlyNeedsPractice] = useState(false);
  const [sortBy, setSortBy] = useState('newest');

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createModalMode, setCreateModalMode] = useState('manual');
  const [deckToRename, setDeckToRename] = useState(null);
  const [deckToDelete, setDeckToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    document.title = 'StudyOS — Flashcards';
  }, []);

  // Keep folder filter synced if URL ?folderId= changes
  useEffect(() => {
    const paramFolderId = searchParams.get('folderId');
    setSelectedFolder(paramFolderId || 'all');
  }, [searchParams]);

  // Support ?deck=<id> deep links from AI Chat redirection
  useEffect(() => {
    const deckId = searchParams.get('deck');
    if (deckId) {
      navigate(`/flashcards/study/${encodeURIComponent(deckId)}`, { replace: true });
    }
  }, [searchParams, navigate]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [libData, folderList] = await Promise.all([
        fetchFlashcardsLibrary({ sort: sortBy }),
        fetchFolders().catch(() => []),
      ]);
      setDecks(Array.isArray(libData?.decks) ? libData.decks : []);
      if (libData?.stats) setStats(libData.stats);
      setFolders(folderList);
    } catch (err) {
      setError(err.message || 'Unable to load your flashcard library.');
    } finally {
      setLoading(false);
    }
  }, [sortBy]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const availableSubjects = useMemo(() => {
    const set = new Set();
    decks.forEach((d) => {
      if (d.subject) set.add(d.subject);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [decks]);

  const filteredDecks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = decks.filter((d) => {
      if (selectedSubject !== 'all' && (d.subject || '').toLowerCase() !== selectedSubject.toLowerCase()) {
        return false;
      }
      if (selectedFolder === 'unfiled' && d.folderId) return false;
      if (selectedFolder !== 'all' && selectedFolder !== 'unfiled' && d.folderId !== selectedFolder) {
        return false;
      }
      if (onlyNeedsPractice && (d.needsPracticeCount || 0) === 0) return false;
      if (q) {
        const hay = `${d.title || ''} ${d.subject || ''} ${d.folderName || ''} ${d.conversationTitle || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'oldest') return [...list].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    if (sortBy === 'updated') return [...list].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    if (sortBy === 'title') return [...list].sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    if (sortBy === 'progress') return [...list].sort((a, b) => (b.progressPercent || 0) - (a.progressPercent || 0));
    return [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [decks, searchQuery, selectedSubject, selectedFolder, onlyNeedsPractice, sortBy]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedSubject !== 'all' ||
    selectedFolder !== 'all' ||
    onlyNeedsPractice;

  const activeFolderObj = useMemo(
    () =>
      selectedFolder !== 'all' && selectedFolder !== 'unfiled'
        ? folders.find((f) => f.id === selectedFolder) || null
        : null,
    [folders, selectedFolder]
  );

  const showAllFlashcards = () => {
    setSelectedFolder('all');
    if (searchParams.has('folderId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('folderId');
      setSearchParams(next, { replace: true });
    }
  };

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedSubject('all');
    setSelectedFolder('all');
    setOnlyNeedsPractice(false);
    if (searchParams.has('folderId')) setSearchParams({});
  };

  const handleOpenCreate = (mode = 'manual') => {
    setCreateModalMode(mode);
    setCreateModalOpen(true);
  };

  const handleDeckCreated = (newDeck) => {
    setCreateModalOpen(false);
    if (newDeck && newDeck.id) {
      navigate(`/flashcards/study/${encodeURIComponent(newDeck.id)}`);
    } else {
      loadData();
    }
  };

  const handleDeckRenamed = (updatedDeck) => {
    setDecks((prev) => prev.map((d) => (d.id === updatedDeck.id ? updatedDeck : d)));
    setDeckToRename(null);
  };

  const handleConfirmDelete = async () => {
    if (!deckToDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteFlashcardDeck(deckToDelete.id);
      setDeckToDelete(null);
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to delete deck.');
      setDeckToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b1326] text-[#dae2fd] flex flex-col lg:flex-row">
      <Sidebar
        activePage="flashcards"
        onPrimaryAction={() => handleOpenCreate('manual')}
        primaryActionLabel="New Flashcard Deck"
      />

      <AppHeader
        leftContent={
          <div className="flex items-center gap-2.5">
            <Layers className="w-5 h-5 text-[#b8c3ff]" aria-hidden="true" />
            <span className="font-display text-lg font-bold tracking-tight text-[#b8c3ff]">
              Flashcards
            </span>
          </div>
        }
      />

      <main className="flex-1 lg:ml-[280px] lg:pt-16 min-h-screen relative overflow-x-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 lg:left-[280px] overflow-hidden"
        >
          <div className="absolute -top-32 right-0 w-[520px] h-[520px] rounded-full bg-[#2e5bff]/10 blur-[120px]" />
          <div className="absolute bottom-0 left-1/4 w-[440px] h-[440px] rounded-full bg-[#8b5cf6]/8 blur-[120px]" />
        </div>

        <div className="relative z-10 max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-8 lg:py-10 space-y-8">
          <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#2e5bff]/15 border border-[#2e5bff]/35 text-[#b8c3ff] text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Interactive Active Recall</span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight text-[#dae2fd] leading-tight">
                Your Knowledge, One Card at a Time.
              </h1>
              <p className="text-sm sm:text-base text-[#c4c5d9] leading-relaxed">
                Master complex concepts with vibrant spaced-recall decks—crafted manually or
                generated straight from your StudyOS AI conversations.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenCreate('ai')}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-[#171f33] hover:bg-[#222a3d] text-[#b8c3ff] border border-[#434656]/50 hover:border-[#b8c3ff]/50 text-sm font-semibold transition-all cursor-pointer"
              >
                <Wand2 className="w-4 h-4" aria-hidden="true" />
                <span>Generate with AI</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenCreate('manual')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-[#2e5bff] via-[#3b6bff] to-[#5d4dff] hover:brightness-110 text-white text-sm font-bold shadow-[0_12px_30px_-8px_rgba(46,91,255,0.65)] transition-all cursor-pointer active:scale-95"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Create Flashcards</span>
              </button>
            </div>
          </header>

          <section aria-label="Flashcard statistics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-3xl bg-[#131b2e]/90 border border-[#434656]/35 p-5 flex items-center gap-4 shadow-lg">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#2e5bff] to-[#5d4dff] flex items-center justify-center text-white shadow-md shrink-0">
                <Layers className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#8e90a2]">Total Decks</p>
                <p className="font-display text-2xl font-extrabold text-[#dae2fd]">
                  {stats.totalDecks}
                </p>
              </div>
            </div>

            <div className="rounded-3xl bg-[#131b2e]/90 border border-[#434656]/35 p-5 flex items-center gap-4 shadow-lg">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#8b5cf6] to-[#ec4899] flex items-center justify-center text-white shadow-md shrink-0">
                <BookOpen className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#8e90a2]">Total Flashcards</p>
                <p className="font-display text-2xl font-extrabold text-[#dae2fd]">
                  {stats.totalCards}
                </p>
              </div>
            </div>

            <div className="rounded-3xl bg-[#131b2e]/90 border border-[#434656]/35 p-5 flex items-center gap-4 shadow-lg">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#10b981] to-[#14b8a6] flex items-center justify-center text-white shadow-md shrink-0">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#8e90a2]">Cards Learned</p>
                <p className="font-display text-2xl font-extrabold text-[#6ee7b7]">
                  {stats.learnedCards}
                </p>
              </div>
            </div>

            <div className="rounded-3xl bg-[#131b2e]/90 border border-[#434656]/35 p-5 flex items-center gap-4 shadow-lg">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#f59e0b] to-[#ff6b4a] flex items-center justify-center text-white shadow-md shrink-0">
                <RotateCcw className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#8e90a2]">Needs Revision</p>
                <p className="font-display text-2xl font-extrabold text-[#fcd34d]">
                  {stats.needsPracticeCards}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-3xl bg-[#131b2e]/85 border border-[#434656]/35 p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between shadow-lg">
            <div className="relative flex-1 min-w-[220px]">
              <label htmlFor="deck-search-input" className="sr-only">
                Search flashcard decks
              </label>
              <Search
                className="w-4 h-4 text-[#8e90a2] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="deck-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search decks by title, subject, or folder..."
                className="w-full rounded-2xl bg-[#171f33] border border-[#434656]/40 pl-11 pr-4 py-2.5 text-sm text-[#dae2fd] placeholder:text-[#8e90a2]/60 focus:border-[#2e5bff] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5 text-xs text-[#8e90a2] px-1">
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Filter:</span>
              </div>

              <label htmlFor="subject-filter" className="sr-only">
                Filter by subject
              </label>
              <select
                id="subject-filter"
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="rounded-xl bg-[#171f33] border border-[#434656]/40 px-3 py-2 text-xs font-semibold text-[#dae2fd] focus:border-[#2e5bff] focus:outline-none"
              >
                <option value="all">All Subjects</option>
                {availableSubjects.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>

              <label htmlFor="folder-filter" className="sr-only">
                Filter by folder
              </label>
              <select
                id="folder-filter"
                value={selectedFolder}
                onChange={(e) => setSelectedFolder(e.target.value)}
                className="rounded-xl bg-[#171f33] border border-[#434656]/40 px-3 py-2 text-xs font-semibold text-[#dae2fd] focus:border-[#2e5bff] focus:outline-none max-w-[170px]"
              >
                <option value="all">All Folders</option>
                <option value="unfiled">Standalone Decks</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                aria-pressed={onlyNeedsPractice}
                onClick={() => setOnlyNeedsPractice((v) => !v)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  onlyNeedsPractice
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-[#171f33] border-[#434656]/40 text-[#c4c5d9] hover:text-white'
                }`}
              >
                Needs Revision
              </button>

              <label htmlFor="sort-select" className="sr-only">
                Sort decks
              </label>
              <select
                id="sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="rounded-xl bg-[#171f33] border border-[#434656]/40 px-3 py-2 text-xs font-semibold text-[#dae2fd] focus:border-[#2e5bff] focus:outline-none"
              >
                <option value="newest">Recently Created</option>
                <option value="updated">Recently Studied</option>
                <option value="title">Title (A–Z)</option>
                <option value="progress">Highest Mastery</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-[#ffb4ab] hover:bg-[#93000a]/20 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </section>

          {selectedFolder !== 'all' && (
            <div className="rounded-2xl bg-[#2e5bff]/12 border border-[#2e5bff]/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs sm:text-sm text-[#dae2fd]">
                Showing flashcards in{' '}
                <strong className="text-[#b8c3ff]">
                  {selectedFolder === 'unfiled'
                    ? 'Standalone Decks'
                    : activeFolderObj?.name || 'selected folder'}
                </strong>
              </p>
              <button
                type="button"
                onClick={showAllFlashcards}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#2e5bff] hover:bg-[#3d6bff] text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Show All Flashcards ({decks.length})</span>
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-2xl bg-[#93000a]/25 border border-[#ffb4ab]/40 p-4 flex items-center justify-between gap-4 text-sm text-[#ffdad6]"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={loadData}
                className="px-3.5 py-1.5 rounded-xl bg-[#ffb4ab]/20 hover:bg-[#ffb4ab]/30 text-xs font-bold cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-72 rounded-3xl bg-[#131b2e]/80 border border-[#434656]/30 p-5 animate-pulse flex flex-col justify-between"
                >
                  <div className="h-24 -mx-5 -mt-5 rounded-t-3xl bg-[#222a3d]" />
                  <div className="space-y-3 mt-4">
                    <div className="h-5 w-2/3 rounded-lg bg-[#222a3d]" />
                    <div className="h-3 w-1/2 rounded-lg bg-[#222a3d]" />
                  </div>
                  <div className="h-10 rounded-2xl bg-[#222a3d]" />
                </div>
              ))}
            </div>
          ) : decks.length === 0 ? (
            <div className="rounded-3xl bg-[#131b2e]/80 border border-dashed border-[#434656]/60 p-10 sm:p-14 text-center max-w-2xl mx-auto my-6">
              <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-[#2e5bff] to-[#8b5cf6] flex items-center justify-center text-white mx-auto mb-5 shadow-[0_14px_35px_rgba(46,91,255,0.4)]">
                <Layers className="w-8 h-8" aria-hidden="true" />
              </div>
              <h2 className="font-display text-2xl font-bold text-[#dae2fd] mb-2">
                No Flashcard Decks Yet
              </h2>
              <p className="text-sm text-[#c4c5d9] leading-relaxed mb-7 max-w-md mx-auto">
                Start building your personal recall library. Create a custom deck from scratch,
                synthesize cards from a topic, or ask your StudyOS AI tutor inside any folder chat.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => handleOpenCreate('manual')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#2e5bff] hover:bg-[#1e48e6] text-white text-sm font-bold shadow-lg cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Create First Deck</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCreate('ai')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#171f33] hover:bg-[#222a3d] text-[#b8c3ff] border border-[#434656]/50 text-sm font-semibold cursor-pointer"
                >
                  <Wand2 className="w-4 h-4" aria-hidden="true" />
                  <span>Generate from Topic</span>
                </button>
                <AppLink
                  to="library"
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl text-sm font-semibold text-[#c4c5d9] hover:text-white hover:bg-[#171f33]"
                >
                  <span>Go to Folder Chats</span>
                </AppLink>
              </div>
            </div>
          ) : filteredDecks.length === 0 ? (
            <div className="rounded-3xl bg-[#131b2e]/70 border border-[#434656]/40 p-10 text-center max-w-lg mx-auto">
              <Search className="w-10 h-10 text-[#8e90a2] mx-auto mb-3" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-[#dae2fd] mb-1">
                {selectedFolder !== 'all'
                  ? `No flashcards in ${activeFolderObj?.name || 'this folder'} yet`
                  : 'No matching decks found'}
              </h2>
              <p className="text-xs text-[#c4c5d9] mb-5">
                {selectedFolder !== 'all'
                  ? 'Create a flashcard deck for this folder or view all flashcard decks across StudyOS.'
                  : 'Try adjusting your search query or clearing active subject/folder filters.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {selectedFolder !== 'all' && (
                  <button
                    type="button"
                    onClick={showAllFlashcards}
                    className="px-4 py-2 rounded-xl bg-[#2e5bff] hover:bg-[#3d6bff] text-white text-xs font-semibold cursor-pointer"
                  >
                    Show All Flashcards ({decks.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-4 py-2 rounded-xl bg-[#171f33] hover:bg-[#222a3d] border border-[#434656]/50 text-[#dae2fd] text-xs font-semibold cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {filteredDecks.map((deck) => (
                <DeckCard
                  key={deck.id}
                  deck={deck}
                  onStudy={(id) => navigate(`/flashcards/study/${encodeURIComponent(id)}`)}
                  onRename={(d) => setDeckToRename(d)}
                  onDelete={(d) => setDeckToDelete(d)}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      <CreateDeckModal
        open={createModalOpen}
        folders={folders}
        defaultFolderId={
          selectedFolder !== 'all' && selectedFolder !== 'unfiled' ? selectedFolder : ''
        }
        initialMode={createModalMode}
        onClose={() => setCreateModalOpen(false)}
        onCreated={handleDeckCreated}
      />

      <EditDeckModal
        open={Boolean(deckToRename)}
        deck={deckToRename}
        folders={folders}
        includeCards={false}
        onClose={() => setDeckToRename(null)}
        onUpdated={handleDeckRenamed}
      />

      <ConfirmDialog
        open={Boolean(deckToDelete)}
        title="Delete Flashcard Deck?"
        message={`Are you sure you want to delete "${deckToDelete?.title || ''}"? All ${
          deckToDelete?.cardCount || 0
        } flashcards and learning progress in this deck will be permanently removed.`}
        confirmLabel="Delete Deck"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeckToDelete(null)}
      />
    </div>
  );
}
