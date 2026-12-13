import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AppShell from '../components/layout/AppShell';
import LibraryToolbar from '../components/library/LibraryToolbar';
import RecentFoldersSection from '../components/library/RecentFoldersSection';
import FolderGrid from '../components/library/FolderGrid';
import PromptDialog from '../components/common/PromptDialog';
import ConfirmDialog from '../components/common/ConfirmDialog';
import { useToast } from '../context/ToastContext';
import {
  createFolder,
  deleteFolder,
  listFolders,
  updateFolder,
} from '../services/foldersService';

export default function Library() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();

  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('recent');
  const [viewMode, setViewMode] = useState('grid');

  const [createOpen, setCreateOpen] = useState(
    () => searchParams.get('create') === '1'
  );
  const [renamingFolder, setRenamingFolder] = useState(null);
  const [deletingFolder, setDeletingFolder] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'StudyOS - Your Library';
  }, []);

  useEffect(() => {
    if (searchParams.get('create') === '1') {
      setCreateOpen(true);
    }
  }, [searchParams]);

  const loadAllFolders = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const list = await listFolders();
      setFolders(list);
    } catch (err) {
      console.error('StudyOS Library: Error loading folders:', err);
      setLoadError(err.message || 'Unable to connect to folder backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllFolders();
  }, [loadAllFolders]);

  const filteredFolders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = q
      ? folders.filter((f) => (f.name || '').toLowerCase().includes(q))
      : [...folders];

    list.sort((a, b) => {
      if (sortBy === 'name') {
        return (a.name || '').localeCompare(b.name || '');
      }
      if (sortBy === 'updated') {
        return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
      }
      return (
        new Date(b.lastAccessedAt || b.updatedAt || b.createdAt || 0) -
        new Date(a.lastAccessedAt || a.updatedAt || a.createdAt || 0)
      );
    });
    return list;
  }, [folders, searchTerm, sortBy]);

  const closeCreateModal = () => {
    setCreateOpen(false);
    if (searchParams.get('create')) {
      const next = new URLSearchParams(searchParams);
      next.delete('create');
      setSearchParams(next, { replace: true });
    }
  };

  const validateFolderName = (raw) => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return 'Please enter a folder name.';
    if (trimmed.length > 100) return 'Folder name cannot exceed 100 characters.';
    return null;
  };

  const handleCreateConfirm = async (rawName) => {
    if (submitting) return;
    const trimmed = rawName.trim();
    setSubmitting(true);
    try {
      const newFolder = await createFolder(trimmed);
      setFolders((prev) => [newFolder, ...prev]);
      closeCreateModal();
      toast.success(`Folder "${trimmed}" created!`);
    } catch (err) {
      console.error('StudyOS Library: Error creating folder:', err);
      toast.error(`Could not create folder: ${err.message || 'Server error.'}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRenameConfirm = async (rawName) => {
    if (submitting || !renamingFolder) return;
    const trimmed = rawName.trim();
    if (trimmed === renamingFolder.name) {
      setRenamingFolder(null);
      return;
    }

    const target = renamingFolder;
    setSubmitting(true);
    try {
      const updated = await updateFolder(target.id, { name: trimmed });
      setFolders((prev) =>
        prev.map((f) =>
          f.id === target.id ? { ...f, ...updated, name: trimmed } : f
        )
      );
      setRenamingFolder(null);
      toast.success('Folder renamed successfully.');
    } catch (err) {
      console.error('StudyOS Library: Error renaming folder:', err);
      toast.error(`Could not rename folder: ${err.message || 'Server error.'}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (submitting || !deletingFolder) return;
    const target = deletingFolder;
    setSubmitting(true);
    try {
      await deleteFolder(target.id);
      setFolders((prev) => prev.filter((f) => f.id !== target.id));
      setDeletingFolder(null);
      toast.info(
        `Folder "${target.name}" deleted. Notes preserved in Non-filed Notes.`
      );
    } catch (err) {
      console.error('StudyOS Library: Error deleting folder:', err);
      toast.error(`Could not delete folder: ${err.message || 'Server error.'}`);
    } finally {
      setSubmitting(false);
    }
  };

  const headerRight = (
    <button
      type="button"
      onClick={() => setCreateOpen(true)}
      className="hidden md:flex items-center gap-2 bg-primary text-on-primary px-4 py-2 rounded-lg font-label-md text-label-md hover:bg-primary-container hover:text-on-primary-container transition-colors shadow-[0_0_15px_rgba(46,91,255,0.2)] cursor-pointer"
    >
      <span className="material-symbols-outlined text-[18px]">add</span>
      <span>New Folder</span>
    </button>
  );

  const deleteConfirmMessage = deletingFolder
    ? `Are you sure you want to delete "${deletingFolder.name}"?\n\n• Uploaded files and resources will be permanently deleted.\n• Conversations and chat history will be permanently deleted.\n• Notes will be safely preserved and moved to Non-filed Notes.\n\nThis action cannot be undone.`
    : '';

  return (
    <AppShell
      activePage="library"
      primaryAction={{ label: 'New Study Session', onClick: () => setCreateOpen(true) }}
      headerRightActions={headerRight}
    >
      <LibraryToolbar
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        sortBy={sortBy}
        onSortChange={setSortBy}
      />

      <RecentFoldersSection
        folders={folders}
        loading={loading}
        loadError={loadError}
      />

      <FolderGrid
        folders={filteredFolders}
        totalFoldersCount={folders.length}
        searchTerm={searchTerm}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        loading={loading}
        loadError={loadError}
        onRetry={loadAllFolders}
        onAddClick={() => setCreateOpen(true)}
        onRename={(folder) => setRenamingFolder(folder)}
        onDelete={(folder) => setDeletingFolder(folder)}
      />

      <PromptDialog
        open={createOpen}
        title="New Folder"
        label="Folder Name"
        initialValue=""
        placeholder="e.g. Calculus III, Neurobiology..."
        confirmLabel="Create Folder"
        validate={validateFolderName}
        onConfirm={handleCreateConfirm}
        onCancel={closeCreateModal}
      />

      <PromptDialog
        open={Boolean(renamingFolder)}
        title="Rename Folder"
        label="Folder Name"
        initialValue={renamingFolder?.name || ''}
        placeholder="Enter folder name..."
        confirmLabel="Save"
        validate={validateFolderName}
        onConfirm={handleRenameConfirm}
        onCancel={() => setRenamingFolder(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingFolder)}
        title="Delete Folder?"
        message={deleteConfirmMessage}
        confirmLabel="Delete Folder"
        cancelLabel="Cancel"
        destructive
        busy={submitting}
        onConfirm={handleDeleteConfirm}
        onClose={() => {
          if (!submitting) setDeletingFolder(null);
        }}
      />
    </AppShell>
  );
}
