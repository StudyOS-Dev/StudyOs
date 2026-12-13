import { apiRequest } from './api';
import { sanitizeHTML } from '../utils/sanitize';

let migrationPromise = null;

export async function migrateLocalNotesIfNeeded(userEmail) {
  if (migrationPromise) return migrationPromise;

  migrationPromise = (async () => {
    const email = userEmail || 'guest@studyos.local';
    const migratedKey = `studyos_notes_migrated_${email}`;
    const storageKey = `studyos_notes_${email}`;

    try {
      if (localStorage.getItem(migratedKey) === 'true') return;
    } catch {
      return;
    }

    let localNotes = [];
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) localNotes = JSON.parse(raw);
    } catch {
      localNotes = [];
    }

    if (!Array.isArray(localNotes) || localNotes.length === 0) {
      try {
        localStorage.setItem(migratedKey, 'true');
      } catch {
        // Ignore storage error
      }
      return;
    }

    try {
      const res = await apiRequest('/api/notes/migrate', {
        method: 'POST',
        body: { notes: localNotes },
      });
      if (res && res.success) {
        try {
          localStorage.setItem(
            `studyos_notes_backup_${email}`,
            localStorage.getItem(storageKey) || '[]'
          );
          localStorage.setItem(migratedKey, 'true');
        } catch {
          // Ignore storage error
        }
      }
    } catch (err) {
      console.warn('StudyOS Notes migration notice:', err.message);
    }
  })();

  return migrationPromise;
}

export async function getAllNotes(userEmail, { summary = false } = {}) {
  await migrateLocalNotesIfNeeded(userEmail);
  const qs = summary ? '?summary=1' : '';
  const data = await apiRequest(`/api/notes${qs}`, { method: 'GET' });
  return Array.isArray(data?.notes) ? data.notes : [];
}

export async function getNotesByFolder(folderId, userEmail, { summary = false } = {}) {
  await migrateLocalNotesIfNeeded(userEmail);
  const params = new URLSearchParams();
  if (folderId) params.set('folderId', folderId);
  if (summary) params.set('summary', '1');
  const qs = params.toString();
  const data = await apiRequest(`/api/notes${qs ? `?${qs}` : ''}`, { method: 'GET' });
  return Array.isArray(data?.notes) ? data.notes : [];
}

export async function getNoteById(noteId) {
  if (!noteId) return null;
  try {
    const data = await apiRequest(`/api/notes/${encodeURIComponent(noteId)}`, {
      method: 'GET',
    });
    return data?.note || data || null;
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
}

export async function createNote({ title = 'Untitled Note', content = '<p></p>', folderId = null } = {}) {
  const data = await apiRequest('/api/notes', {
    method: 'POST',
    body: {
      title: (title || '').trim() || 'Untitled Note',
      content: sanitizeHTML(content || '<p></p>'),
      folderId: folderId || null,
    },
  });
  return data?.note || data;
}

export async function updateNote(noteId, updates) {
  const payload = {};
  if (updates.title !== undefined) {
    payload.title = (updates.title || '').trim() || 'Untitled Note';
  }
  if (updates.content !== undefined) {
    payload.content = sanitizeHTML(updates.content);
  }
  if (updates.folderId !== undefined) {
    payload.folderId = updates.folderId || null;
  }

  const data = await apiRequest(`/api/notes/${encodeURIComponent(noteId)}`, {
    method: 'PATCH',
    body: payload,
  });
  return data?.note || data;
}

export async function deleteNote(noteId) {
  return apiRequest(`/api/notes/${encodeURIComponent(noteId)}`, {
    method: 'DELETE',
  });
}

export async function duplicateNote(noteId) {
  const original = await getNoteById(noteId);
  if (!original) return null;
  return createNote({
    title: `${original.title || 'Untitled Note'} (Copy)`,
    content: original.content || '<p></p>',
    folderId: original.folderId || null,
  });
}

export async function getFolders() {
  const data = await apiRequest('/api/folders', { method: 'GET' });
  return Array.isArray(data?.folders) ? data.folders : [];
}

export async function createFolder(name) {
  const data = await apiRequest('/api/folders', {
    method: 'POST',
    body: { name: name.trim() },
  });
  return data?.folder || data;
}

export async function moveNoteToFolder(noteId, folderId) {
  return updateNote(noteId, { folderId: folderId || null });
}

export async function convertNoteToFolder(noteId, customFolderName) {
  const note = await getNoteById(noteId);
  if (!note) throw new Error('Note not found');
  const folderName = (customFolderName && customFolderName.trim()) || note.title || 'Untitled Folder';
  const newFolder = await createFolder(folderName);
  const updatedNote = await updateNote(noteId, { folderId: newFolder.id });
  return { folder: newFolder, note: updatedNote };
}
