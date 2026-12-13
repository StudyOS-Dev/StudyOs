import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Layers, Plus, Search, Wand2, BookOpen, ArrowRight } from 'lucide-react';
import FolderWorkspaceShell from '../components/layout/FolderWorkspaceShell';
import AppLink from '../components/routing/AppLink';
import DeckCard from '../components/flashcards/DeckCard';
import CreateDeckModal from '../components/flashcards/CreateDeckModal';
import EditDeckModal from '../components/flashcards/EditDeckModal';
import ConfirmDialog from '../components/common/ConfirmDialog';
import {
  deleteFlashcardDeck,
  fetchFlashcardsLibrary,
  fetchFolders,
} from '../services/flashcardService';

/**
 * Folder-scoped Flashcards workspace (/folder-flashcards?id=<folderId>).
 * Keeps the user inside FolderWorkspaceShell and shows only decks belonging to the active folder,
 * with a clean empty state and a button to view all flashcard decks across all folders.
 */
export default function FolderFlashcards() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const folderId = searchParams.get('id') || '';

  const [folder, setFolder] = useState(null);
  const [decks, setDecks] = useState([]);
  const [globalDeckCount, setGlobalDeckCount] = useState(0);
  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(Boolean(folderId));
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createModalMode, setCreateModalMode] = useState('manual');
  const [deckToRename, setDeckToRename] = useState(null);
  const [deckToDelete, setDeckToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadFolderDecks = useCallback(async () => {
    if (!folderId) {
      setDecks([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const [libData, folderList] = await Promise.all([
        fetchFlashcardsLibrary({ folderId }),
        fetchFolders().catch(() => []),
      ]);
      setDecks(Array.isArray(libData?.decks) ? libData.decks : []);
      setGlobalDeckCount(libData?.stats?.totalDecks ?? 0);
      setFolders(Array.isArray(folderList) ? folderList : []);
    } catch (err) {
      setError(err.message || 'Unable to load flashcards for this folder.');
    } finally {
      setLoading(false);
    }
  }, [folderId]);

  useEffect(() => {
    loadFolderDecks();
  }, [loadFolderDecks]);

  const filteredDecks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return decks;
    return decks.filter((d) => {
      const hay = `${d.title || ''} ${d.subject || ''} ${d.conversationTitle || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [decks, searchQuery]);

  const folderStats = useMemo(() => {
    let totalCards = 0;
    let learnedCards = 0;
    for (const d of decks) {
      totalCards += d.cardCount || 0;
      learnedCards += d.knownCount || 0;
    }
    return { deckCount: decks.length, totalCards, learnedCards };
  }, [decks]);

  const handleOpenCreate = (mode = 'manual') => {
    setCreateModalMode(mode);
    setCreateModalOpen(true);
  };

  const handleDeckCreated = (newDeck) => {
    setCreateModalOpen(false);
    if (newDeck && newDeck.id) {
      navigate(`/flashcards/study/${encodeURIComponent(newDeck.id)}`);
    } else {
      loadFolderDecks();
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
      await loadFolderDecks();
    } catch (err) {
      setError(err.message || 'Failed to delete flashcard deck.');
      setDeckToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <FolderWorkspaceShell
      folderId={folderId}
      activeTab="flashcards"
      onFolderLoaded={setFolder}
    >
      <main className="flex-1 overflow-y-auto px-4 md:px-8 py-6 w-full max-w-[1440px] mx-auto flex flex-col space-y-6">
        {/* Toolbar Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-headline-md text-xl sm:text-2xl font-bold text-on-surface flex items-center gap-2.5">
              <Layers className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
              <span>{folder?.name ? `${folder.name} Flashcards` : 'Folder Flashcards'}</span>
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              {loading
                ? 'Loading folder flashcard decks...'
                : `${folderStats.deckCount} ${folderStats.deckCount === 1 ? 'deck' : 'decks'} • ${folderStats.totalCards} cards • ${folderStats.learnedCards} learned`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <AppLink
              to="flashcards"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-container-high hover:bg-surface-variant border border-outline-variant/40 text-on-surface text-xs font-semibold transition-all no-underline"
            >
              <BookOpen className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              <span>
                Show All Flashcards{globalDeckCount > 0 ? ` (${globalDeckCount})` : ''}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-on-surface-variant" aria-hidden="true" />
            </AppLink>

            <button
              type="button"
              onClick={() => handleOpenCreate('ai')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#171f33] hover:bg-[#222a3d] text-[#b8c3ff] border border-[#434656]/50 hover:border-[#b8c3ff]/50 text-xs font-semibold transition-all cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Generate with AI</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenCreate('manual')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#2e5bff] to-[#5d4dff] hover:brightness-110 text-white text-xs font-bold shadow-md transition-all cursor-pointer active:scale-95"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Create Flashcards</span>
            </button>
          </div>
        </div>

        {/* Search bar when decks exist */}
        {!loading && decks.length > 0 && (
          <div className="relative max-w-md">
            <label htmlFor="folder-flashcards-search" className="sr-only">
              Search folder flashcards
            </label>
            <Search
              className="w-4 h-4 text-[#8e90a2] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="folder-flashcards-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search decks in this folder..."
              className="w-full rounded-xl bg-surface-container-low border border-outline-variant/40 pl-10 pr-4 py-2 text-xs sm:text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none"
            />
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-[#93000a]/25 border border-[#ffb4ab]/40 p-4 flex items-center justify-between gap-4 text-xs sm:text-sm text-[#ffdad6]"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={loadFolderDecks}
              className="px-3 py-1.5 rounded-lg bg-[#ffb4ab]/20 hover:bg-[#ffb4ab]/30 text-xs font-bold cursor-pointer"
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
                className="h-64 rounded-3xl bg-[#131b2e]/80 border border-[#434656]/30 p-5 animate-pulse"
              />
            ))}
          </div>
        ) : decks.length === 0 ? (
          <div className="rounded-3xl bg-[#131b2e]/80 border border-dashed border-[#434656]/60 p-8 sm:p-12 text-center max-w-2xl mx-auto my-6">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#2e5bff] to-[#8b5cf6] flex items-center justify-center text-white mx-auto mb-4 shadow-[0_12px_30px_rgba(46,91,255,0.35)]">
              <Layers className="w-7 h-7" aria-hidden="true" />
            </div>
            <h3 className="font-display text-xl font-bold text-[#dae2fd] mb-2">
              No Flashcards in {folder?.name || 'This Folder'} Yet
            </h3>
            <p className="text-xs sm:text-sm text-[#c4c5d9] leading-relaxed mb-6 max-w-md mx-auto">
              This folder doesn&apos;t have any flashcard decks yet. Create a deck for{' '}
              <strong className="text-[#dae2fd]">{folder?.name || 'this subject'}</strong>,
              generate one from your AI chat, or browse all your existing flashcard decks.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => handleOpenCreate('manual')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2e5bff] hover:bg-[#1e48e6] text-white text-xs sm:text-sm font-bold shadow-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Create Deck Here</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenCreate('ai')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#171f33] hover:bg-[#222a3d] text-[#b8c3ff] border border-[#434656]/50 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <Wand2 className="w-4 h-4" aria-hidden="true" />
                <span>Generate with AI</span>
              </button>
              <AppLink
                to="flashcards"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface-container-high hover:bg-surface-variant border border-outline-variant/40 text-[#dae2fd] text-xs sm:text-sm font-semibold no-underline"
              >
                <BookOpen className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>
                  Show All Flashcards{globalDeckCount > 0 ? ` (${globalDeckCount})` : ''}
                </span>
              </AppLink>
            </div>
          </div>
        ) : filteredDecks.length === 0 ? (
          <div className="rounded-3xl bg-[#131b2e]/70 border border-[#434656]/40 p-8 text-center max-w-md mx-auto">
            <Search className="w-8 h-8 text-[#8e90a2] mx-auto mb-2.5" aria-hidden="true" />
            <h3 className="font-display text-base font-bold text-[#dae2fd] mb-1">
              No matching decks in {folder?.name || 'this folder'}
            </h3>
            <p className="text-xs text-[#c4c5d9] mb-4">
              Try a different search term or view all flashcard decks across StudyOS.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="px-3.5 py-2 rounded-xl bg-[#2e5bff] text-white text-xs font-semibold cursor-pointer"
              >
                Clear Search
              </button>
              <AppLink
                to="flashcards"
                className="px-3.5 py-2 rounded-xl bg-surface-container-high border border-outline-variant/40 text-xs font-semibold text-on-surface no-underline"
              >
                Show All Flashcards
              </AppLink>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6 pb-10">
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
      </main>

      <CreateDeckModal
        open={createModalOpen}
        folders={folders}
        defaultFolderId={folderId}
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
    </FolderWorkspaceShell>
  );
}
