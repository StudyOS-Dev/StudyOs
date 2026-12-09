/**
 * StudyOS - Smart Notes Data Service (MongoDB-Backed Architecture)
 * 
 * Centralizes all data operations for notes and folders using Promise-based methods.
 * Notes and folders are integrated directly with authenticated MongoDB APIs:
 *   - /api/folders  (Folder CRUD & access tracking)
 *   - /api/notes    (Notes CRUD, folder filtering, and idempotent localStorage migration)
 * 
 * LocalStorage notes (studyos_notes_<email>) are safely and idempotently migrated
 * to MongoDB on first load without data loss.
 */

(function (window) {
    'use strict';

    // Current logged-in user helper
    function getCurrentUser() {
        try {
            return JSON.parse(localStorage.getItem('currentUser'));
        } catch (e) {
            return null;
        }
    }

    function getUserEmail() {
        const user = getCurrentUser();
        return user ? user.email : 'guest@studyos.local';
    }

    /**
     * Basic HTML sanitizer to strip dangerous script tags, onerror handlers,
     * javascript: URLs, and iframes before persisting or rendering.
     * Synchronous utility function for zero UI overhead.
     */
    function sanitizeHTML(dirtyHtml) {
        if (!dirtyHtml || typeof dirtyHtml !== 'string') return '';
        
        // Defensive check for headless / test environments
        if (typeof document === 'undefined') {
            return dirtyHtml
                .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
                .replace(/\bon\w+\s*=\s*(["'][^"']*["']|[^\s>]+)/gi, '');
        }

        const temp = document.createElement('div');
        temp.innerHTML = dirtyHtml;

        // Remove script, iframe, object, embed tags
        const dangerousTags = temp.querySelectorAll('script, iframe, object, embed, applet, meta, link');
        dangerousTags.forEach(el => el.remove());

        // Remove on* event handlers and javascript: attributes from all elements
        const allElements = temp.querySelectorAll('*');
        allElements.forEach(el => {
            Array.from(el.attributes).forEach(attr => {
                const attrName = (attr.name || '').toLowerCase();
                const attrVal = (attr.value || '').toLowerCase().trim();
                if (attrName.startsWith('on') || attrVal.startsWith('javascript:')) {
                    el.removeAttribute(attr.name);
                }
            });
        });

        return temp.innerHTML;
    }

    // ----------------------------------------------------
    // LOCALSTORAGE MIGRATION CONTROLLER (Single-Flight)
    // ----------------------------------------------------
    let migrationPromise = null;

    /**
     * Safely and idempotently migrates legacy notes stored in localStorage
     * (studyos_notes_<email>) into MongoDB Atlas via POST /api/notes/migrate.
     */
    async function migrateLocalNotesIfNeeded() {
        if (migrationPromise) return migrationPromise;

        migrationPromise = (async () => {
            const email = getUserEmail();
            const migratedKey = `studyos_notes_migrated_${email}`;
            const storageKey = `studyos_notes_${email}`;

            // If already marked as successfully migrated, nothing to do
            try {
                if (typeof localStorage !== 'undefined' && localStorage.getItem(migratedKey) === 'true') {
                    return;
                }
            } catch (_) {}

            // Read raw notes from localStorage
            let localNotes = [];
            try {
                if (typeof localStorage !== 'undefined') {
                    const raw = localStorage.getItem(storageKey);
                    if (raw) {
                        localNotes = JSON.parse(raw);
                    }
                }
            } catch (e) {
                console.error('StudyOS: Error reading localStorage notes for migration:', e);
            }

            // If no local notes exist, mark as migrated and return
            if (!Array.isArray(localNotes) || localNotes.length === 0) {
                try {
                    if (typeof localStorage !== 'undefined') {
                        localStorage.setItem(migratedKey, 'true');
                    }
                } catch (_) {}
                return;
            }

            // Attempt batch migration to MongoDB
            try {
                const res = await fetch('/api/notes/migrate', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Accept': 'application/json'
                    },
                    credentials: 'same-origin',
                    body: JSON.stringify({ notes: localNotes })
                });

                if (res.status === 401) {
                    // User not authenticated yet; reset so it retries upon login
                    migrationPromise = null;
                    return;
                }

                if (!res.ok) {
                    let errText = `Migration server status ${res.status}`;
                    try {
                        const errJson = await res.json();
                        if (errJson && errJson.message) errText = errJson.message;
                    } catch (_) {}
                    console.error('StudyOS: Notes migration failed:', errText);
                    // Retain original localStorage data; reset promise so next session retries
                    migrationPromise = null;
                    return;
                }

                const result = await res.json();
                console.log(`StudyOS: Notes successfully migrated to MongoDB (${result.imported} imported, ${result.skipped} skipped).`);

                // Create backup before marking as migrated; DO NOT delete original localStorage yet
                try {
                    if (typeof localStorage !== 'undefined') {
                        localStorage.setItem(`studyos_notes_backup_${email}`, JSON.stringify(localNotes));
                        localStorage.setItem(migratedKey, 'true');
                    }
                } catch (e) {
                    console.warn('StudyOS: Could not set migration completion flag in localStorage:', e);
                }
            } catch (netErr) {
                console.error('StudyOS: Network error during notes migration:', netErr);
                // Retain localStorage data untouched and allow retry
                migrationPromise = null;
            }
        })();

        return migrationPromise;
    }

    // ----------------------------------------------------
    // LOCALSTORAGE CACHE SYNCHRONIZATION
    // ----------------------------------------------------
    /**
     * Keep local studyos_notes_<email> synchronized with MongoDB operations
     * so that offline fallback or instant page loads reflect recent edits.
     */
    function updateLocalNotesCache(action, noteOrId) {
        try {
            if (typeof localStorage === 'undefined') return;
            const email = getUserEmail();
            const storageKey = `studyos_notes_${email}`;
            const raw = localStorage.getItem(storageKey);
            let list = raw ? JSON.parse(raw) : [];
            if (!Array.isArray(list)) list = [];

            if (action === 'upsert' && noteOrId && noteOrId.id) {
                const idx = list.findIndex(n => n.id === noteOrId.id);
                if (idx >= 0) {
                    list[idx] = { ...list[idx], ...noteOrId };
                } else {
                    list.unshift(noteOrId);
                }
            } else if (action === 'delete' && typeof noteOrId === 'string') {
                list = list.filter(n => n.id !== noteOrId);
            }
            localStorage.setItem(storageKey, JSON.stringify(list));
        } catch (e) {
            console.warn('StudyOS: Non-blocking error updating local notes cache:', e);
        }
    }

    // ----------------------------------------------------
    // NOTES CRUD OPERATIONS (MongoDB Single Source of Truth)
    // ----------------------------------------------------

    /**
     * Retrieve all notes belonging to the authenticated user.
     * @returns {Promise<Array>}
     */
    async function getAllNotes() {
        await migrateLocalNotesIfNeeded();
        try {
            const res = await fetch('/api/notes', {
                method: 'GET',
                headers: { 'Accept': 'application/json' },
                credentials: 'same-origin'
            });

            if (res.status === 401) {
                console.warn('StudyOS NotesService: Session unauthenticated.');
                return [];
            }

            if (!res.ok) {
                let errorMsg = `Server error ${res.status}`;
                try {
                    const errData = await res.json();
                    if (errData && errData.message) errorMsg = errData.message;
                } catch (_) {}
                throw new Error(errorMsg);
            }

            const data = await res.json();
            return Array.isArray(data.notes) ? data.notes : [];
        } catch (err) {
            console.error('StudyOS NotesService: Error fetching notes from MongoDB:', err);
            // Offline fallback to localStorage cache if present
            try {
                if (typeof localStorage !== 'undefined') {
                    const raw = localStorage.getItem(`studyos_notes_${getUserEmail()}`);
                    if (raw) return JSON.parse(raw);
                }
            } catch (_) {}
            throw err;
        }
    }

    /**
     * Retrieve all notes belonging to a specific folder.
     * @param {string} folderId
     * @returns {Promise<Array>}
     */
    async function getNotesByFolder(folderId) {
        if (!folderId) return [];
        await migrateLocalNotesIfNeeded();
        try {
            const res = await fetch(`/api/notes?folderId=${encodeURIComponent(folderId)}`, {
                method: 'GET',
                headers: { 'Accept': 'application/json' },
                credentials: 'same-origin'
            });

            if (res.status === 401 || res.status === 404) {
                return [];
            }

            if (!res.ok) {
                let errorMsg = `Server error ${res.status}`;
                try {
                    const errData = await res.json();
                    if (errData && errData.message) errorMsg = errData.message;
                } catch (_) {}
                throw new Error(errorMsg);
            }

            const data = await res.json();
            return Array.isArray(data.notes) ? data.notes : [];
        } catch (err) {
            console.error('StudyOS NotesService: Error fetching folder notes from MongoDB:', err);
            // Offline fallback
            try {
                if (typeof localStorage !== 'undefined') {
                    const raw = localStorage.getItem(`studyos_notes_${getUserEmail()}`);
                    if (raw) {
                        const parsed = JSON.parse(raw);
                        return parsed.filter(n => n.folderId === folderId);
                    }
                }
            } catch (_) {}
            throw err;
        }
    }

    /**
     * Get a single note by ID.
     * @param {string} id
     * @returns {Promise<Object|null>}
     */
    async function getNoteById(id) {
        if (!id || typeof id !== 'string') return null;
        await migrateLocalNotesIfNeeded();
        try {
            const res = await fetch(`/api/notes/${encodeURIComponent(id)}`, {
                method: 'GET',
                headers: { 'Accept': 'application/json' },
                credentials: 'same-origin'
            });

            if (res.status === 404 || res.status === 400 || res.status === 401) {
                return null;
            }

            if (!res.ok) {
                let errorMsg = `Server error ${res.status}`;
                try {
                    const errData = await res.json();
                    if (errData && errData.message) errorMsg = errData.message;
                } catch (_) {}
                throw new Error(errorMsg);
            }

            const data = await res.json();
            return data.note || data;
        } catch (err) {
            console.error('StudyOS NotesService: Error fetching note by ID:', err);
            // Offline fallback
            try {
                if (typeof localStorage !== 'undefined') {
                    const raw = localStorage.getItem(`studyos_notes_${getUserEmail()}`);
                    if (raw) {
                        const parsed = JSON.parse(raw);
                        return parsed.find(n => n.id === id) || null;
                    }
                }
            } catch (_) {}
            throw err;
        }
    }

    /**
     * Create a new note in MongoDB.
     * @param {Object} data
     * @returns {Promise<Object>} Created note object
     */
    async function createNote(data = {}) {
        await migrateLocalNotesIfNeeded();
        const payload = {
            title: data.title ? data.title.trim() : 'Untitled Note',
            content: sanitizeHTML(data.content || '<p></p>'),
            folderId: data.folderId || null
        };
        if (data.id) {
            payload.id = data.id;
        }

        try {
            const res = await fetch('/api/notes', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });

            const resData = await res.json().catch(() => ({}));
            if (!res.ok) {
                const errorMsg = resData.message || `Failed to create note (status ${res.status})`;
                throw new Error(errorMsg);
            }

            const created = resData.note || resData;
            updateLocalNotesCache('upsert', created);
            return created;
        } catch (err) {
            console.error('StudyOS NotesService: Error creating note in MongoDB:', err);
            throw err;
        }
    }

    /**
     * Update an existing note's title, content, and/or folder association.
     * @param {string} id
     * @param {Object} updates
     * @returns {Promise<Object>}
     */
    async function updateNote(id, updates = {}) {
        if (!id || typeof id !== 'string') throw new Error('Valid note ID is required for update.');
        await migrateLocalNotesIfNeeded();

        const payload = {};
        if (updates.title !== undefined) {
            payload.title = updates.title.trim() || 'Untitled Note';
        }
        if (updates.content !== undefined) {
            payload.content = sanitizeHTML(updates.content);
        }
        if (updates.folderId !== undefined) {
            payload.folderId = updates.folderId;
        }

        try {
            const res = await fetch(`/api/notes/${encodeURIComponent(id)}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });

            if (res.status === 404) {
                throw new Error('Note not found on server.');
            }

            const resData = await res.json().catch(() => ({}));
            if (!res.ok) {
                const errorMsg = resData.message || `Failed to update note (status ${res.status})`;
                throw new Error(errorMsg);
            }

            const updated = resData.note || resData;
            updateLocalNotesCache('upsert', updated);
            return updated;
        } catch (err) {
            console.error('StudyOS NotesService: Error updating note in MongoDB:', err);
            throw err;
        }
    }

    /**
     * Delete a note by ID.
     * @param {string} id
     * @returns {Promise<boolean>}
     */
    async function deleteNote(id) {
        if (!id || typeof id !== 'string') return false;
        await migrateLocalNotesIfNeeded();

        try {
            const res = await fetch(`/api/notes/${encodeURIComponent(id)}`, {
                method: 'DELETE',
                headers: { 'Accept': 'application/json' },
                credentials: 'same-origin'
            });

            if (res.status === 404) {
                updateLocalNotesCache('delete', id);
                return false;
            }

            if (!res.ok) {
                const resData = await res.json().catch(() => ({}));
                const errorMsg = resData.message || `Failed to delete note (status ${res.status})`;
                throw new Error(errorMsg);
            }

            updateLocalNotesCache('delete', id);
            return true;
        } catch (err) {
            console.error('StudyOS NotesService: Error deleting note from MongoDB:', err);
            throw err;
        }
    }

    /**
     * Duplicate an existing note.
     * @param {string} id
     * @returns {Promise<Object|null>}
     */
    async function duplicateNote(id) {
        const original = await getNoteById(id);
        if (!original) return null;

        return createNote({
            title: `${original.title} (Copy)`,
            content: original.content,
            folderId: original.folderId
        });
    }

    // ----------------------------------------------------
    // FOLDER INTEGRATION (MongoDB Folder API)
    // ----------------------------------------------------

    /**
     * Retrieve all folders for the authenticated user from the MongoDB Folder API.
     * @returns {Promise<Array>}
     */
    async function getFolders() {
        try {
            const res = await fetch('/api/folders', {
                method: 'GET',
                headers: { 'Accept': 'application/json' },
                credentials: 'same-origin'
            });

            if (res.status === 401) {
                console.warn('StudyOS NotesService: Session unauthenticated.');
                return [];
            }

            if (!res.ok) {
                let errorMsg = `Server error ${res.status}`;
                try {
                    const errData = await res.json();
                    if (errData && errData.message) errorMsg = errData.message;
                } catch (_) {}
                throw new Error(errorMsg);
            }

            const data = await res.json();
            return Array.isArray(data.folders) ? data.folders : [];
        } catch (e) {
            console.error('StudyOS NotesService: Error fetching folders from MongoDB:', e);
            throw e;
        }
    }

    /**
     * Retrieve a single folder by ID from the MongoDB Folder API.
     * @param {string} folderId
     * @returns {Promise<Object|null>}
     */
    async function getFolderById(folderId) {
        if (!folderId || typeof folderId !== 'string') return null;

        try {
            const res = await fetch(`/api/folders/${encodeURIComponent(folderId)}`, {
                method: 'GET',
                headers: { 'Accept': 'application/json' },
                credentials: 'same-origin'
            });

            if (res.status === 404 || res.status === 400 || res.status === 401) {
                return null;
            }

            if (!res.ok) {
                let errorMsg = `Server error ${res.status}`;
                try {
                    const errData = await res.json();
                    if (errData && errData.message) errorMsg = errData.message;
                } catch (_) {}
                throw new Error(errorMsg);
            }

            const data = await res.json();
            return data.folder || data;
        } catch (e) {
            console.error('StudyOS NotesService: Error fetching folder by ID:', e);
            throw e;
        }
    }

    /**
     * Create a new folder in MongoDB via POST /api/folders.
     * @param {string} name
     * @returns {Promise<Object>} Created folder object { id, name, ... }
     */
    async function createFolder(name) {
        if (!name || typeof name !== 'string' || !name.trim()) {
            throw new Error('Folder name cannot be empty.');
        }
        const trimmed = name.trim();
        if (trimmed.length > 100) {
            throw new Error('Folder name cannot exceed 100 characters.');
        }

        const res = await fetch('/api/folders', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            credentials: 'same-origin',
            body: JSON.stringify({ name: trimmed })
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
            const errorMsg = data.message || `Failed to create folder (status ${res.status})`;
            throw new Error(errorMsg);
        }

        return data.folder || data;
    }

    /**
     * Move a note to a target folder (or null for root/unfiled).
     * @param {string} noteId
     * @param {string|null} targetFolderId
     * @returns {Promise<Object|null>}
     */
    async function moveNoteToFolder(noteId, targetFolderId) {
        return updateNote(noteId, { folderId: targetFolderId });
    }

    /**
     * Convert note to folder:
     * 1. Creates a brand new folder in MongoDB via POST /api/folders.
     * 2. Moves note inside it by updating note.folderId to the new folder's MongoDB ID.
     * @param {string} noteId
     * @param {string} [customFolderName]
     * @returns {Promise<Object>} { folder, note }
     */
    async function convertNoteToFolder(noteId, customFolderName) {
        const note = await getNoteById(noteId);
        if (!note) {
            throw new Error('Note not found');
        }

        const folderName = (customFolderName && customFolderName.trim()) || note.title || 'Untitled Folder';
        
        const newFolder = await createFolder(folderName);
        if (!newFolder || !newFolder.id) {
            throw new Error('Could not create folder');
        }

        const updatedNote = await updateNote(noteId, { folderId: newFolder.id });

        return {
            folder: newFolder,
            note: updatedNote
        };
    }

    /**
     * Compute note count for a folder.
     * @param {string} folderId
     * @returns {Promise<number>}
     */
    async function syncFolderItems(folderId) {
        if (!folderId) return 0;
        try {
            const notes = await getNotesByFolder(folderId);
            return notes.length;
        } catch (_) {
            return 0;
        }
    }

    // Expose public asynchronous API on window.NotesService
    window.NotesService = {
        migrateLocalNotesIfNeeded,
        getAllNotes,
        getNotesByFolder,
        getNoteById,
        createNote,
        updateNote,
        deleteNote,
        duplicateNote,
        getFolders,
        getFolderById,
        createFolder,
        moveNoteToFolder,
        convertNoteToFolder,
        syncFolderItems,
        sanitizeHTML
    };

})(typeof window !== 'undefined' ? window : globalThis);
