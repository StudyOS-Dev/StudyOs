/**
 * StudyOS - Smart Notes Data Service (Asynchronous Architecture)
 * 
 * Centralizes all data operations for notes and folders using Promise-based methods.
 * UI controllers await these service methods, ensuring the frontend architecture is
 * ready for a seamless drop-in transition to a Node.js / Express / MongoDB REST API:
 * 
 *   GET    /api/notes            -> getAllNotes()
 *   GET    /api/notes?folder=id  -> getNotesByFolder(folderId)
 *   GET    /api/notes/:id        -> getNoteById(id)
 *   POST   /api/notes            -> createNote(data)
 *   PUT    /api/notes/:id        -> updateNote(id, data)
 *   DELETE /api/notes/:id        -> deleteNote(id)
 *   POST   /api/notes/:id/dup    -> duplicateNote(id)
 *   POST   /api/notes/:id/convert-> convertNoteToFolder(id, folderName)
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
     * Retrieve all folders for the current user from StudyOS folders storage.
     * @returns {Promise<Array>}
     */
    async function getFolders() {
        const email = getUserEmail();
        try {
            const allFolders = JSON.parse(localStorage.getItem('folders')) || {};
            return Promise.resolve(allFolders[email] || []);
        } catch (e) {
            console.error('Error fetching folders:', e);
            return Promise.resolve([]);
        }
    }

    /**
     * Save folders array back to existing StudyOS storage.
     * @param {Array} foldersArray
     */
    function saveFolders(foldersArray) {
        const email = getUserEmail();
        try {
            const allFolders = JSON.parse(localStorage.getItem('folders')) || {};
            allFolders[email] = foldersArray;
            localStorage.setItem('folders', JSON.stringify(allFolders));
        } catch (e) {
            console.error('Error saving folders:', e);
        }
    }

    /**
     * Create a new folder in StudyOS.
     * @param {string} name
     * @returns {Promise<Object|null>}
     */
    async function createFolder(name) {
        if (!name || !name.trim()) return null;
        const trimmed = name.trim();
        const newFolder = {
            id: 'folder_' + (crypto.randomUUID ? crypto.randomUUID() : Date.now()),
            name: trimmed,
            itemCount: 0,
            lastModified: new Date().toISOString()
        };
        const currentFolders = await getFolders();
        currentFolders.push(newFolder);
        saveFolders(currentFolders);
        return newFolder;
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
     * 1. Creates a brand new folder named after the note.
     * 2. Moves note inside it.
     * 3. Syncs folder itemCount and timestamps.
     * @param {string} noteId
     * @param {string} [customFolderName]
     * @returns {Promise<Object>}
     */
    async function convertNoteToFolder(noteId, customFolderName) {
        const note = await getNoteById(noteId);
        if (!note) {
            throw new Error('Note not found');
        }

        const folderName = (customFolderName && customFolderName.trim()) || note.title || 'Untitled Folder';
        
        const newFolder = await createFolder(folderName);
        if (!newFolder) {
            throw new Error('Could not create folder');
        }

        const updatedNote = await updateNote(noteId, { folderId: newFolder.id });
        await syncFolderItems(newFolder.id);

        return {
            folder: newFolder,
            note: updatedNote
        };
    }

    /**
     * Keep folder item count and timestamp synced with notes.
     * @param {string} folderId
     * @returns {Promise<void>}
     */
    async function syncFolderItems(folderId) {
        if (!folderId) return;
        const notes = (await getAllNotes()).filter(n => n.folderId === folderId);
        const folders = await getFolders();
        const folder = folders.find(f => f.id === folderId);
        if (folder) {
            folder.itemCount = notes.length;
            folder.lastModified = new Date().toISOString();
            saveFolders(folders);
        }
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
        createFolder,
        moveNoteToFolder,
        convertNoteToFolder,
        syncFolderItems,
        sanitizeHTML
    };

})(window);
