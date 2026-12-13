import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import * as notesService from '../services/notesService';
import { htmlToMarkdown, sanitizeFilename, stripHtmlToText } from '../utils/sanitize';
import NotesLayout from '../components/notes/NotesLayout';
import NotesSidebar from '../components/notes/NotesSidebar';
import NotesToolbar from '../components/notes/NotesToolbar';
import NotesEditor from '../components/notes/NotesEditor';
import NotesAIAssistant from '../components/notes/NotesAIAssistant';
import ConfirmDialog from '../components/common/ConfirmDialog';
import AppLink from '../components/routing/AppLink';
import { getRouteHref } from '../config/routes';
import {
  ConvertToFolderModal,
  InsertImageModal,
  MoveNoteModal,
} from '../components/notes/NotesModals';

export default function Notes() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [notesList, setNotesList] = useState([]);
  const [folders, setFolders] = useState([]);
  const [currentNote, setCurrentNote] = useState(null);
  const [titleValue, setTitleValue] = useState('');
  const [navigationFolder, setNavigationFolder] = useState(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [saveStatus, setSaveStatus] = useState('Saved');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modals
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [convertModalOpen, setConvertModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState(null);

  // Refs for race-protected autosave & rich-text selection
  const editorRef = useRef(null);
  const titleInputRef = useRef(null);
  const savedRangeRef = useRef(null);
  const autoSaveTimerRef = useRef(null);
  const isSavingRef = useRef(false);
  const pendingSaveRef = useRef(false);
  const hasUnsavedRef = useRef(false);
  const activeSavePromiseRef = useRef(null);
  const currentNoteRef = useRef(null);
  const titleValueRef = useRef('');
  const toastTimerRef = useRef(null);

  useEffect(() => {
    document.title = 'StudyOS — Smart Notes';
  }, []);

  useEffect(() => {
    currentNoteRef.current = currentNote;
  }, [currentNote]);

  useEffect(() => {
    titleValueRef.current = titleValue;
  }, [titleValue]);

  const showToast = useCallback((message, type = 'info', extra = null) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type, ...(extra || {}) });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3800);
  }, []);

  const syncUrlNoteId = useCallback(
    (noteId) => {
      if (!noteId) return;
      const next = new URLSearchParams(searchParams);
      if (next.get('id') !== noteId) {
        next.set('id', noteId);
        setSearchParams(next, { replace: true });
      }
    },
    [searchParams, setSearchParams]
  );

  const refreshDrawerNotes = useCallback(
    async (folderIdOverride) => {
      const folderFilter =
        folderIdOverride !== undefined
          ? folderIdOverride
          : navigationFolder?.id || null;
      const list = folderFilter
        ? await notesService.getNotesByFolder(folderFilter, user?.email, { summary: true })
        : await notesService.getAllNotes(user?.email, { summary: true });
      setNotesList(list);
      return list;
    },
    [navigationFolder?.id, user?.email]
  );

  // Initial load
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      window.location.replace('/login.html');
      return;
    }

    let active = true;
    const requestedNoteId = searchParams.get('id');
    const requestedFolderId = searchParams.get('folderId');

    (async () => {
      setLoading(true);
      setError('');
      try {
        const loadedFolders = await notesService.getFolders().catch(() => []);
        if (!active) return;
        setFolders(loadedFolders);

        let matchedFolder = null;
        if (requestedFolderId) {
          matchedFolder = loadedFolders.find((f) => f.id === requestedFolderId) || null;
          setNavigationFolder(matchedFolder);
          if (!matchedFolder) {
            showToast('The requested folder could not be found or has been deleted.', 'warning');
          }
        } else {
          setNavigationFolder(null);
        }

        const allNotes = await notesService.getAllNotes(user.email, { summary: true });
        if (!active) return;

        let activeNote = null;
        if (requestedNoteId) {
          activeNote = await notesService.getNoteById(requestedNoteId);
        }

        if (!activeNote) {
          if (matchedFolder) {
            const existingInFolder = allNotes.find((n) => n.folderId === matchedFolder.id);
            activeNote = existingInFolder
              ? await notesService.getNoteById(existingInFolder.id)
              : await notesService.createNote({
                  title: 'Untitled Note',
                  content: '<p></p>',
                  folderId: matchedFolder.id,
                });
          } else {
            const firstNote = allNotes[0];
            activeNote = firstNote
              ? await notesService.getNoteById(firstNote.id)
              : await notesService.createNote({
                  title: 'Untitled Note',
                  content: '<p></p>',
                  folderId: null,
                });
          }
        }

        if (!active) return;
        setCurrentNote(activeNote);
        setTitleValue(activeNote.title || '');
        hasUnsavedRef.current = false;
        setSaveStatus('Saved');
        syncUrlNoteId(activeNote.id);

        const drawerNotes = matchedFolder
          ? await notesService.getNotesByFolder(matchedFolder.id, user.email, { summary: true })
          : allNotes;
        if (active) setNotesList(drawerNotes);
      } catch (err) {
        if (active) setError(err.message || 'Failed to load Smart Notes.');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
    // Run once after auth resolves
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user?.id]);

  // Save current note with concurrency + pending-save queue protection
  const saveCurrentNote = useCallback(async () => {
    const activeNote = currentNoteRef.current;
    if (!activeNote) return null;

    if (isSavingRef.current) {
      pendingSaveRef.current = true;
      return activeSavePromiseRef.current;
    }

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }

    const targetId = activeNote.id;
    const updatedTitle = (titleValueRef.current || '').trim() || 'Untitled Note';
    const updatedContent = editorRef.current ? editorRef.current.innerHTML : activeNote.content;

    if (
      !hasUnsavedRef.current &&
      !pendingSaveRef.current &&
      updatedTitle === activeNote.title &&
      updatedContent === activeNote.content
    ) {
      setSaveStatus('Saved');
      return activeNote;
    }

    isSavingRef.current = true;
    setSaveStatus('Saving');

    const promise = (async () => {
      try {
        const updated = await notesService.updateNote(targetId, {
          title: updatedTitle,
          content: updatedContent,
        });

        if (updated && currentNoteRef.current && currentNoteRef.current.id === targetId) {
          setCurrentNote(updated);
          if (!pendingSaveRef.current) {
            hasUnsavedRef.current = false;
            setSaveStatus('Saved');
          }
          await refreshDrawerNotes();
        }
        return updated;
      } catch (err) {
        console.error('Error saving note:', err);
        setSaveStatus('Unsaved');
        throw err;
      } finally {
        isSavingRef.current = false;
        activeSavePromiseRef.current = null;
        if (pendingSaveRef.current) {
          pendingSaveRef.current = false;
          await saveCurrentNote();
        }
      }
    })();

    activeSavePromiseRef.current = promise;
    return promise;
  }, [refreshDrawerNotes]);

  const triggerAutoSave = useCallback(() => {
    hasUnsavedRef.current = true;
    setSaveStatus('Unsaved');
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      saveCurrentNote().catch(() => {});
    }, 800);
  }, [saveCurrentNote]);

  const flushPendingSave = useCallback(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    if (hasUnsavedRef.current || pendingSaveRef.current) {
      saveCurrentNote().catch(() => {});
    }
  }, [saveCurrentNote]);

  // Flush on page hide / visibility change / unmount
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushPendingSave();
    };
    const onBeforeUnload = () => flushPendingSave();

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onBeforeUnload);
    };
  }, [flushPendingSave]);

  // Selection & Rich-Text Commands
  const saveSelection = useCallback(() => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedRangeRef.current = sel.getRangeAt(0);
    }
  }, []);

  const restoreSelection = useCallback(() => {
    if (savedRangeRef.current) {
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
      }
    }
  }, []);

  const executeCommand = useCallback(
    (command, value = null) => {
      if (!editorRef.current) return;
      editorRef.current.focus();
      restoreSelection();
      document.execCommand(command, false, value);
      saveSelection();
      triggerAutoSave();
    },
    [restoreSelection, saveSelection, triggerAutoSave]
  );

  // Keyboard shortcuts (Ctrl+S, Ctrl+B, Ctrl+I, Ctrl+U)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        saveCurrentNote()
          .then(() => showToast('Note saved', 'success'))
          .catch(() => showToast('Failed to save note.', 'error'));
      } else if (document.activeElement === editorRef.current) {
        if (key === 'b') {
          e.preventDefault();
          executeCommand('bold');
        } else if (key === 'i') {
          e.preventDefault();
          executeCommand('italic');
        } else if (key === 'u') {
          e.preventDefault();
          executeCommand('underline');
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [executeCommand, saveCurrentNote, showToast]);

  const handleInsertImageFile = useCallback(
    (file) => {
      if (!file.type.startsWith('image/')) {
        showToast('Please choose a valid image file.', 'warning');
        return;
      }
      if (file.size > 2.5 * 1024 * 1024) {
        showToast('Image is larger than 2.5MB. Please choose a smaller image.', 'warning');
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        restoreSelection();
        executeCommand('insertImage', ev.target?.result);
      };
      reader.readAsDataURL(file);
    },
    [executeCommand, restoreSelection, showToast]
  );

  const loadNoteIntoEditor = useCallback(
    (note) => {
      if (!note) return;
      setCurrentNote(note);
      setTitleValue(note.title || '');
      hasUnsavedRef.current = false;
      setSaveStatus('Saved');
      syncUrlNoteId(note.id);
    },
    [syncUrlNoteId]
  );

  const handleSelectNote = async (note) => {
    if (currentNote && currentNote.id === note.id) {
      if (window.innerWidth < 1024) setDrawerOpen(false);
      return;
    }
    if (hasUnsavedRef.current || isSavingRef.current || autoSaveTimerRef.current) {
      await saveCurrentNote().catch(() => {});
    }
    const fresh = await notesService.getNoteById(note.id);
    loadNoteIntoEditor(fresh || note);
    if (window.innerWidth < 1024) setDrawerOpen(false);
  };

  const handleCreateNewNote = async () => {
    if (hasUnsavedRef.current || isSavingRef.current || autoSaveTimerRef.current) {
      await saveCurrentNote().catch(() => {});
    }
    const created = await notesService.createNote({
      title: 'Untitled Note',
      content: '<p></p>',
      folderId: navigationFolder?.id || null,
    });
    loadNoteIntoEditor(created);
    await refreshDrawerNotes();
    setTimeout(() => {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }, 30);
  };

  const handleDuplicate = async () => {
    if (!currentNote) return;
    if (hasUnsavedRef.current || isSavingRef.current) await saveCurrentNote().catch(() => {});
    const dup = await notesService.duplicateNote(currentNote.id);
    if (dup) {
      loadNoteIntoEditor(dup);
      await refreshDrawerNotes();
      showToast('Note duplicated', 'success');
    }
  };

  const handleMoveNote = async (targetFolderId) => {
    if (!currentNote) return;
    const updated = await notesService.moveNoteToFolder(currentNote.id, targetFolderId);
    setCurrentNote(updated);
    setMoveModalOpen(false);
    await refreshDrawerNotes();
    showToast('Note moved successfully', 'success');
  };

  const handleConvertNoteToFolder = async (folderName) => {
    if (!currentNote) return;
    if (hasUnsavedRef.current || isSavingRef.current) await saveCurrentNote().catch(() => {});
    const result = await notesService.convertNoteToFolder(currentNote.id, folderName);
    setNavigationFolder(result.folder);
    setFolders((prev) => [result.folder, ...prev]);
    setConvertModalOpen(false);
    loadNoteIntoEditor(result.note);
    await refreshDrawerNotes(result.folder.id);
    showToast(`Converted! Note is now inside folder "${result.folder.name}".`, 'success', {
      linkHref: getRouteHref('folderNotes', { id: result.folder.id }),
      linkTo: 'folderNotes',
      linkQuery: { id: result.folder.id },
      linkLabel: 'Open Folder Notes →',
    });
  };

  const handleDeleteNote = async () => {
    if (!currentNote || deleting) return;
    setDeleting(true);
    try {
      await notesService.deleteNote(currentNote.id);
      setDeleteModalOpen(false);
      const remaining = await notesService.getAllNotes(user?.email, { summary: true });
      if (remaining.length > 0) {
        if (navigationFolder) {
          const nextInFolder = remaining.find((n) => n.folderId === navigationFolder.id);
          if (nextInFolder) {
            const fullNext = await notesService.getNoteById(nextInFolder.id);
            loadNoteIntoEditor(fullNext || nextInFolder);
          } else {
            await handleCreateNewNote();
          }
        } else {
          const fullFirst = await notesService.getNoteById(remaining[0].id);
          loadNoteIntoEditor(fullFirst || remaining[0]);
        }
      } else {
        await handleCreateNewNote();
      }
      await refreshDrawerNotes();
      showToast('Note deleted', 'info');
    } catch (err) {
      showToast(err.message || 'Failed to delete note.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const downloadFile = (filename, content) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleNavigateBack = async (e, href) => {
    if (hasUnsavedRef.current || isSavingRef.current || autoSaveTimerRef.current) {
      e.preventDefault();
      try {
        await saveCurrentNote();
      } catch {
        // Proceed even if save errored
      }
      navigate(href);
    }
  };

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return notesList;
    return notesList.filter((n) => {
      const t = (n.title || '').toLowerCase();
      const c = stripHtmlToText(n.content || '').toLowerCase();
      return t.includes(q) || c.includes(q);
    });
  }, [notesList, searchQuery]);

  if (loading || authLoading) {
    return (
      <div className="min-h-screen bg-[#0b1326] text-[#dae2fd] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#2e5bff] border-t-transparent animate-spin" />
          <p className="text-xs text-[#c4c5d9]">Loading Smart Notes...</p>
        </div>
      </div>
    );
  }

  if (error && !currentNote) {
    return (
      <div className="min-h-screen bg-[#0b1326] text-[#dae2fd] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-[#171f33] border border-[#ffb4ab]/30 p-6 text-center space-y-4">
          <h1 className="font-display text-lg font-bold text-[#ffb4ab]">Unable to Load Notes</h1>
          <p className="text-xs text-[#c4c5d9]">{error}</p>
          <AppLink
            to="library"
            className="inline-block px-4 py-2 rounded-xl bg-[#2e5bff] text-white text-xs font-semibold"
          >
            Back to Library
          </AppLink>
        </div>
      </div>
    );
  }

  return (
    <NotesLayout
      noteTitle={titleValue}
      navigationFolder={navigationFolder}
      saveStatus={saveStatus}
      onToggleDrawer={() => setDrawerOpen((v) => !v)}
      onManualSave={() =>
        saveCurrentNote()
          .then(() => showToast('Note saved', 'success'))
          .catch(() => showToast('Failed to save note. Check connection.', 'error'))
      }
      onCreateNote={handleCreateNewNote}
      onDuplicate={handleDuplicate}
      onOpenMove={async () => {
        if (hasUnsavedRef.current || isSavingRef.current) await saveCurrentNote().catch(() => {});
        const latestFolders = await notesService.getFolders().catch(() => folders);
        setFolders(latestFolders);
        setMoveModalOpen(true);
      }}
      onOpenConvert={async () => {
        if (hasUnsavedRef.current || isSavingRef.current) await saveCurrentNote().catch(() => {});
        setConvertModalOpen(true);
      }}
      onExportTxt={() => {
        if (!currentNote) return;
        const html = editorRef.current ? editorRef.current.innerHTML : currentNote.content;
        downloadFile(
          `${sanitizeFilename(titleValue)}.txt`,
          `${titleValue || 'Untitled Note'}\n\n${stripHtmlToText(html)}`
        );
      }}
      onExportMd={() => {
        if (!currentNote) return;
        const html = editorRef.current ? editorRef.current.innerHTML : currentNote.content;
        downloadFile(
          `${sanitizeFilename(titleValue)}.md`,
          `# ${titleValue || 'Untitled Note'}\n\n${htmlToMarkdown(html)}`
        );
      }}
      onOpenDelete={() => setDeleteModalOpen(true)}
      onNavigateBack={handleNavigateBack}
      toast={toast}
      sidebar={
        <NotesSidebar
          open={drawerOpen}
          notes={filteredNotes}
          activeNoteId={currentNote?.id}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSelectNote={handleSelectNote}
          onCreateNote={handleCreateNewNote}
          onClose={() => setDrawerOpen(false)}
        />
      }
      toolbar={
        <NotesToolbar
          onCommand={executeCommand}
          onOpenImageModal={() => {
            saveSelection();
            setImageModalOpen(true);
          }}
        />
      }
      editor={
        <NotesEditor
          noteId={currentNote?.id}
          title={titleValue}
          initialContent={currentNote?.content || '<p></p>'}
          updatedAt={currentNote?.updatedAt}
          editorRef={editorRef}
          titleInputRef={titleInputRef}
          onTitleChange={(val) => {
            setTitleValue(val);
            triggerAutoSave();
          }}
          onContentInput={triggerAutoSave}
          onFlushSave={flushPendingSave}
          onSaveSelection={saveSelection}
          onPasteImageFile={handleInsertImageFile}
        />
      }
      aiAssistant={
        <NotesAIAssistant
          editorRef={editorRef}
          onSaveSelection={saveSelection}
          onInsertText={(text) => executeCommand('insertText', text)}
          onInsertHtml={(html) => executeCommand('insertHTML', html)}
          onNotify={showToast}
        />
      }
      modals={
        <>
          <MoveNoteModal
            open={moveModalOpen}
            folders={folders}
            currentFolderId={currentNote?.folderId}
            onClose={() => setMoveModalOpen(false)}
            onSave={handleMoveNote}
            onCreateFolder={async (name) => {
              const created = await notesService.createFolder(name);
              setFolders((prev) => [created, ...prev]);
              showToast(`Folder "${created.name}" created!`, 'success');
              return created;
            }}
          />

          <ConvertToFolderModal
            open={convertModalOpen}
            defaultName={titleValue || 'New Folder'}
            onClose={() => setConvertModalOpen(false)}
            onConfirm={handleConvertNoteToFolder}
          />

          <InsertImageModal
            open={imageModalOpen}
            onClose={() => setImageModalOpen(false)}
            onInsertFile={handleInsertImageFile}
            onInsertUrl={(url) => {
              restoreSelection();
              executeCommand('insertImage', url);
            }}
          />

          <ConfirmDialog
            open={deleteModalOpen}
            title="Delete Note?"
            message="Are you sure you want to delete this note? This action cannot be undone."
            confirmLabel="Delete"
            busy={deleting}
            onConfirm={handleDeleteNote}
            onClose={() => setDeleteModalOpen(false)}
          />
        </>
      }
    />
  );
}
