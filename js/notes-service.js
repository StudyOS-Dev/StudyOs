/**
 * StudyOS - Smart Notes Data Service (Asynchronous Architecture)
 * 
 * Centralizes all data operations for notes and folders using Promise-based methods.
 * Folders are integrated directly with the authenticated MongoDB API (/api/folders).
 * Note content remains safely persisted in user-scoped localStorage (studyos_notes_<email>).
 * 
 * Folder API endpoints integrated:
 *   GET    /api/folders          -> getFolders()
 *   GET    /api/folders/:id      -> getFolderById(id)
 *   POST   /api/folders          -> createFolder(name)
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

    // Storage key for user's notes
    function getNotesStorageKey() {
        return `studyos_notes_${getUserEmail()}`;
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
                const attrName = attr.name.toLowerCase();
                const attrVal = attr.value.toLowerCase().trim();
                if (attrName.startsWith('on') || attrVal.startsWith('javascript:')) {
                    el.removeAttribute(attr.name);
                }
            });
        });

        return temp.innerHTML;
    }

    // Internal raw read
    function readRawNotes() {
        const key = getNotesStorageKey();
        try {
            const raw = localStorage.getItem(key);
            if (raw) {
                return JSON.parse(raw);
            }
        } catch (e) {
            console.error('Error reading notes from localStorage:', e);
        }

        // If no notes exist yet, initialize with sample starter note
        const defaultNotes = [
            {
                id: 'note_starter_1',
                title: 'Welcome to Smart Notes ✍️',
                content: `<h2>Welcome to your distraction-free writing space!</h2>
<p>Smart Notes is designed for deep focus, structured thoughts, and seamless organization.</p>
<h3>Quick tips to get started:</h3>
<ul>
    <li><strong>Highlight text</strong> to reveal formatting options or use the top toolbar.</li>
    <li>Use <em>Ctrl+B</em> for bold, <em>Ctrl+I</em> for italic, and <em>Ctrl+Z</em> to undo.</li>
    <li>Paste images directly from your clipboard or use the image button in the toolbar.</li>
    <li>Click the <strong>AI Assistant</strong> button in the bottom right for grammar help, summaries, and explanations.</li>
    <li>Use the <strong>More (⋯)</strong> menu to duplicate, move to folder, or <em>Convert to Folder</em>.</li>
</ul>
<p>Happy studying!</p>`,
                folderId: null,
                createdAt: new Date(Date.now() - 3600000).toISOString(),
                updatedAt: new Date().toISOString()
            }
        ];
        writeRawNotes(defaultNotes);
        return defaultNotes;
    }

    // Internal raw write
    function writeRawNotes(notesArray) {
        const key = getNotesStorageKey();
        try {
            localStorage.setItem(key, JSON.stringify(notesArray));
        } catch (e) {
            if (e.name === 'QuotaExceededError') {
                console.error('LocalStorage quota exceeded! In production, notes are stored in MongoDB/S3.');
                if (typeof window !== 'undefined' && window.StudyOSUI) {
                    window.StudyOSUI.toast('Warning: LocalStorage quota reached. In the full-stack version, data is saved directly to your MongoDB database.', 'warning', 6000);
                } else if (typeof window !== 'undefined' && window.alert) {
                    // Fallback only if no UI system loaded
                    console.warn('LocalStorage quota reached.');
                }
            } else {
                console.error('Failed to save notes:', e);
            }
        }
    }

    /**
     * Retrieve all notes belonging to the current user.
     * @returns {Promise<Array>}
     */
    async function getAllNotes() {
        return Promise.resolve(readRawNotes());
    }

    /**
     * Retrieve all notes belonging to a specific folder.
     * @param {string} folderId
     * @returns {Promise<Array>}
     */
    async function getNotesByFolder(folderId) {
        const notes = await getAllNotes();
        if (!folderId) return [];
        return notes.filter(n => n.folderId === folderId);
    }

    /**
     * Get a single note by ID.
     * @param {string} id
     * @returns {Promise<Object|null>}
     */
    async function getNoteById(id) {
        const notes = await getAllNotes();
        return notes.find(n => n.id === id) || null;
    }

    /**
     * Create a new note.
     * Note model:
     * - id: string
     * - title: string
     * - content: sanitized HTML string
     * - folderId: string | null
     * - createdAt: ISO 8601 string
     * - updatedAt: ISO 8601 string
     * @param {Object} data
     * @returns {Promise<Object>}
     */
    async function createNote(data = {}) {
        const notes = await getAllNotes();
        const newNote = {
            id: 'note_' + (crypto.randomUUID ? crypto.randomUUID() : Date.now()),
            title: data.title ? data.title.trim() : 'Untitled Note',
            content: sanitizeHTML(data.content || '<p></p>'),
            folderId: data.folderId || null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        notes.unshift(newNote); // newest at the top
        writeRawNotes(notes);

        if (newNote.folderId) {
            await syncFolderItems(newNote.folderId);
        }

        return newNote;
    }

    /**
     * Update an existing note's title and/or content.
     * @param {string} id
     * @param {Object} updates
     * @returns {Promise<Object|null>}
     */
    async function updateNote(id, updates = {}) {
        const notes = await getAllNotes();
        const index = notes.findIndex(n => n.id === id);
        if (index === -1) return null;

        const note = notes[index];
        if (updates.title !== undefined) {
            note.title = updates.title.trim() || 'Untitled Note';
        }
        if (updates.content !== undefined) {
            note.content = sanitizeHTML(updates.content);
        }
        if (updates.folderId !== undefined) {
            const oldFolderId = note.folderId;
            note.folderId = updates.folderId;
            if (oldFolderId && oldFolderId !== note.folderId) {
                await syncFolderItems(oldFolderId);
            }
            if (note.folderId) {
                await syncFolderItems(note.folderId);
            }
        }
        note.updatedAt = new Date().toISOString();

        // Move updated note to the top of list
        notes.splice(index, 1);
        notes.unshift(note);
        writeRawNotes(notes);

        if (note.folderId) {
            await syncFolderItems(note.folderId);
        }

        return note;
    }

    /**
     * Delete a note by ID.
     * @param {string} id
     * @returns {Promise<boolean>}
     */
    async function deleteNote(id) {
        const notes = await getAllNotes();
        const noteToDelete = notes.find(n => n.id === id);
        const filtered = notes.filter(n => n.id !== id);
        writeRawNotes(filtered);

        if (noteToDelete && noteToDelete.folderId) {
            await syncFolderItems(noteToDelete.folderId);
        }
        return true;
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
     * Deprecated: Folders are now stored in MongoDB via /api/folders.
     * Preserved as a no-op for backward compatibility.
     * @param {Array} [foldersArray]
     */
    function saveFolders(foldersArray) {
        // No-op: MongoDB is now the single source of truth for folders.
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
     * Compute note count for a folder. Does not mutate legacy storage.
     * @param {string} folderId
     * @returns {Promise<number>}
     */
    async function syncFolderItems(folderId) {
        if (!folderId) return 0;
        const notes = (await getAllNotes()).filter(n => n.folderId === folderId);
        return notes.length;
    }

    // Expose public asynchronous API on window.NotesService
    window.NotesService = {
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

})(window);
