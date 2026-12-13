import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import FolderWorkspaceShell from '../components/layout/FolderWorkspaceShell';
import NotesToolbar from '../components/folderNotes/NotesToolbar';
import NoteListCard from '../components/folderNotes/NoteListCard';
import FolderNotesEmptyState from '../components/folderNotes/FolderNotesEmptyState';
import ConfirmDialog from '../components/common/ConfirmDialog';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../context/ToastContext';
import { getRouteHref } from '../config/routes';
import * as notesService from '../services/notesService';
import { extractNotePlainText } from '../utils/sanitize';

export default function FolderNotes() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const folderId = searchParams.get('id') || '';

  const { user } = useAuth();
  const toast = useToast();

  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(Boolean(folderId));
  const [loadError, setLoadError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('recent');
  const [openMenuNoteId, setOpenMenuNoteId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [notePendingDelete, setNotePendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadFolderNotes = useCallback(async () => {
    if (!folderId) {
      setNotes([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError('');
    try {
      const list = await notesService.getNotesByFolder(folderId, user?.email, { summary: true });
      setNotes(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('StudyOS: Failed to load folder notes', err);
      setLoadError('Error loading notes. Please refresh.');
    } finally {
      setLoading(false);
    }
  }, [folderId, user?.email]);

  useEffect(() => {
    loadFolderNotes();
  }, [loadFolderNotes]);

  // Close open context menu on outside click or Escape key
  useEffect(() => {
    if (!openMenuNoteId) return undefined;

    const handleOutside = (e) => {
      if (!e.target.closest('.context-menu-container')) {
        setOpenMenuNoteId(null);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setOpenMenuNoteId(null);
      }
    };

    document.addEventListener('click', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('click', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openMenuNoteId]);

  // Read server-computed plain-text previews & word counts (falls back cleanly if raw content exists)
  const preparedNotes = useMemo(() => {
    return notes.map((note) => {
      const hasServerSummary = typeof note.preview === 'string';
      const rawText = hasServerSummary
        ? note.preview
        : extractNotePlainText(note.content || '');
      const previewText = rawText
        ? rawText.length > 260
          ? `${rawText.slice(0, 260).trimEnd()}…`
          : rawText
        : 'No additional text';
      const wordCount =
        typeof note.wordCount === 'number'
          ? note.wordCount
          : rawText
            ? rawText.split(/\s+/).filter(Boolean).length
            : 0;
      return {
        note,
        plainLower: rawText.toLowerCase(),
        previewText,
        wordCount,
      };
    });
  }, [notes]);

  const filteredAndSortedNotes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = query
      ? preparedNotes.filter(
          ({ note, plainLower }) =>
            (note.title || '').toLowerCase().includes(query) ||
            plainLower.includes(query)
        )
      : [...preparedNotes];

    filtered.sort((a, b) => {
      if (sortBy === 'title') {
        return (a.note.title || '').localeCompare(b.note.title || '');
      }
      if (sortBy === 'newest') {
        return new Date(b.note.createdAt || 0) - new Date(a.note.createdAt || 0);
      }
      return new Date(b.note.updatedAt || 0) - new Date(a.note.updatedAt || 0);
    });

    return filtered;
  }, [preparedNotes, searchQuery, sortBy]);

  const handleCreateNote = async () => {
    if (!folderId || creating) return;
    setCreating(true);
    try {
      const newNote = await notesService.createNote({
        title: 'Untitled Note',
        content: '<p></p>',
        folderId,
      });
      navigate(getRouteHref('notes', { id: newNote.id, folderId }));
    } catch (err) {
      console.error('StudyOS: Error creating note', err);
      toast.error('Failed to create note. Please try again.');
      setCreating(false);
    }
  };

  const handleDuplicateNote = async (note) => {
    try {
      await notesService.duplicateNote(note.id);
      toast.success('Note duplicated successfully.');
      await loadFolderNotes();
    } catch (err) {
      console.error('StudyOS: Error duplicating note', err);
      toast.error('Failed to duplicate note.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!notePendingDelete || deleting) return;
    setDeleting(true);
    try {
      await notesService.deleteNote(notePendingDelete.id);
      setNotePendingDelete(null);
      toast.info('Note deleted.');
      await loadFolderNotes();
    } catch (err) {
      console.error('StudyOS: Error deleting note', err);
      toast.error('Failed to delete note.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <FolderWorkspaceShell folderId={folderId} activeTab="notes">
      <main className="flex-1 overflow-y-auto px-4 md:px-8 py-6 w-full max-w-[1600px] mx-auto flex flex-col">
        <NotesToolbar
          totalCount={notes.length}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          sortBy={sortBy}
          onSortChange={setSortBy}
          onCreateNote={handleCreateNote}
          creating={creating}
        />

        {loading && (
          <div className="flex flex-col items-center justify-center py-20 text-on-surface-variant">
            <span className="material-symbols-outlined text-3xl animate-spin text-primary mb-3">
              progress_activity
            </span>
            <p className="text-xs font-code-sm">Loading folder notes...</p>
          </div>
        )}

        {!loading && loadError && (
          <div className="text-error text-center p-6">
            <span className="material-symbols-outlined text-3xl mb-2">error</span>
            <p className="text-xs">{loadError}</p>
          </div>
        )}

        {!loading && !loadError && filteredAndSortedNotes.length === 0 && (
          <FolderNotesEmptyState onCreateNote={handleCreateNote} creating={creating} />
        )}

        {!loading && !loadError && filteredAndSortedNotes.length > 0 && (
          <div
            id="notes-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 pb-12"
          >
            {filteredAndSortedNotes.map(({ note, previewText, wordCount }) => (
              <NoteListCard
                key={note.id}
                note={note}
                folderId={folderId}
                previewText={previewText}
                wordCount={wordCount}
                isMenuOpen={openMenuNoteId === note.id}
                onToggleMenu={(id) =>
                  setOpenMenuNoteId((prev) => (prev === id ? null : id))
                }
                onCloseMenu={() => setOpenMenuNoteId(null)}
                onDuplicate={handleDuplicateNote}
                onDelete={(target) => setNotePendingDelete(target)}
              />
            ))}
          </div>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(notePendingDelete)}
        title="Delete Note?"
        message={`Are you sure you want to delete "${
          notePendingDelete?.title || 'Untitled Note'
        }"? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        destructive
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          if (!deleting) setNotePendingDelete(null);
        }}
      />
    </FolderWorkspaceShell>
  );
}
