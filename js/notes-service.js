/**
 * StudyOS - Smart Notes Data Service
 * 
 * This service centralizes all data operations for notes and folders.
 * It is decoupled from the UI/DOM so that when migrating to React.js and
 * a Node.js / Express / MongoDB backend, you only need to replace the LocalStorage
 * calls in this file with fetch() / axios calls to your REST API endpoints:
 * 
 *   GET    /api/notes            -> getAllNotes()
 *   GET    /api/notes/:id        -> getNoteById(id)
 *   POST   /api/notes            -> createNote(data)
 *   PUT    /api/notes/:id        -> updateNote(id, data)
 *   DELETE /api/notes/:id        -> deleteNote(id)
 *   POST   /api/notes/:id/convert-> convertNoteToFolder(id, folderName)
 */

(function (window) {
    'use strict';

    // Current logged in user helper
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
     * In the future Node/Express backend, use libraries like 'sanitize-html' or 'DOMPurify'.
     */
    function sanitizeHTML(dirtyHtml) {
        if (!dirtyHtml || typeof dirtyHtml !== 'string') return '';
        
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

    /**
     * Retrieve all notes belonging to the current user.
     */
    function getAllNotes() {
        const key = getNotesStorageKey();
        try {
            const raw = localStorage.getItem(key);
            if (raw) {
                return JSON.parse(raw);
            }
        } catch (e) {
            console.error('Error reading notes from localStorage:', e);
        }

        // If no notes exist yet, initialize with sample starter notes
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
        saveAllNotes(defaultNotes);
        return defaultNotes;
    }

    /**
     * Save the entire notes array back to LocalStorage.
     */
    function saveAllNotes(notesArray) {
        const key = getNotesStorageKey();
        try {
            localStorage.setItem(key, JSON.stringify(notesArray));
        } catch (e) {
            if (e.name === 'QuotaExceededError') {
                console.error('LocalStorage quota exceeded! In production, images and notes are stored in MongoDB/S3.');
                alert('Warning: LocalStorage quota reached. In the full-stack version, data is saved directly to your MongoDB database.');
            } else {
                console.error('Failed to save notes:', e);
            }
        }
    }

    /**
     * Get a single note by ID.
     */
    function getNoteById(id) {
        const notes = getAllNotes();
        return notes.find(n => n.id === id) || null;
    }

    /**
     * Create a new note.
     * Note model matches MongoDB schema expectations:
     * - id / _id
     * - title
     * - content
     * - folderId (nullable)
     * - createdAt
     * - updatedAt
     */
    function createNote(data = {}) {
        const notes = getAllNotes();
        const newNote = {
            id: 'note_' + (crypto.randomUUID ? crypto.randomUUID() : Date.now()),
            title: data.title ? data.title.trim() : 'Untitled Note',
            content: sanitizeHTML(data.content || '<p></p>'),
            folderId: data.folderId || null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        notes.unshift(newNote); // newest at the top
        saveAllNotes(notes);

        // Synchronize with existing folder item counts if assigned to a folder
        if (newNote.folderId) {
            syncFolderItems(newNote.folderId);
        }

        return newNote;
    }

    /**
     * Update an existing note's title and/or content.
     */
    function updateNote(id, updates = {}) {
        const notes = getAllNotes();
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
                syncFolderItems(oldFolderId);
            }
            if (note.folderId) {
                syncFolderItems(note.folderId);
            }
        }
        note.updatedAt = new Date().toISOString();

        // Move updated note to the top of list
        notes.splice(index, 1);
        notes.unshift(note);
        saveAllNotes(notes);

        if (note.folderId) {
            syncFolderItems(note.folderId);
        }

        return note;
    }

    /**
     * Delete a note by ID.
     */
    function deleteNote(id) {
        const notes = getAllNotes();
        const noteToDelete = notes.find(n => n.id === id);
        const filtered = notes.filter(n => n.id !== id);
        saveAllNotes(filtered);

        if (noteToDelete && noteToDelete.folderId) {
            syncFolderItems(noteToDelete.folderId);
        }
        return true;
    }

    /**
     * Duplicate an existing note.
     */
    function duplicateNote(id) {
        const original = getNoteById(id);
        if (!original) return null;

        return createNote({
            title: `${original.title} (Copy)`,
            content: original.content,
            folderId: original.folderId
        });
    }

    /**
     * Retrieve all folders for the current user from StudyOS folders storage.
     * Reuses the existing format created by library.js:
     * localStorage['folders'][userEmail] = [ { id, name, itemCount, lastModified }, ... ]
     */
    function getFolders() {
        const email = getUserEmail();
        try {
            const allFolders = JSON.parse(localStorage.getItem('folders')) || {};
            return allFolders[email] || [];
        } catch (e) {
            console.error('Error fetching folders:', e);
            return [];
        }
    }

    /**
     * Save folders array back to existing StudyOS storage.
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
     */
    function createFolder(name) {
        if (!name || !name.trim()) return null;
        const trimmed = name.trim();
        const newFolder = {
            id: 'folder_' + (crypto.randomUUID ? crypto.randomUUID() : Date.now()),
            name: trimmed,
            itemCount: 0,
            lastModified: new Date().toISOString()
        };
        const currentFolders = getFolders();
        currentFolders.push(newFolder);
        saveFolders(currentFolders);
        return newFolder;
    }

    /**
     * Move a note to a target folder (or null for root/unfiled).
     */
    function moveNoteToFolder(noteId, targetFolderId) {
        return updateNote(noteId, { folderId: targetFolderId });
    }

    /**
     * CONVERT NOTE TO FOLDER (Feature Requirement #8):
     * 1. Creates a brand new folder named after the note (or a custom name).
     * 2. Preserves the original note and moves it into the newly created folder.
     * 3. Retains all formatted text, images, and metadata.
     * 4. Updates folder itemCount and lastModified timestamps.
     */
    function convertNoteToFolder(noteId, customFolderName) {
        const note = getNoteById(noteId);
        if (!note) {
            throw new Error('Note not found');
        }

        const folderName = (customFolderName && customFolderName.trim()) || note.title || 'Untitled Folder';
        
        // 1. Create the folder using existing StudyOS structure
        const newFolder = createFolder(folderName);
        if (!newFolder) {
            throw new Error('Could not create folder');
        }

        // 2. Assign note to this folder, preserving everything
        const updatedNote = updateNote(noteId, { folderId: newFolder.id });

        // 3. Sync folder item count and timestamps
        syncFolderItems(newFolder.id);

        return {
            folder: newFolder,
            note: updatedNote
        };
    }

    /**
     * Keep folder item count and timestamp synced with notes
     */
    function syncFolderItems(folderId) {
        if (!folderId) return;
        const notes = getAllNotes().filter(n => n.folderId === folderId);
        const folders = getFolders();
        const folder = folders.find(f => f.id === folderId);
        if (folder) {
            folder.itemCount = notes.length;
            folder.lastModified = new Date().toISOString();
            saveFolders(folders);
        }
    }

    // Expose public API on window.NotesService
    window.NotesService = {
        getAllNotes,
        getNoteById,
        createNote,
        updateNote,
        deleteNote,
        duplicateNote,
        getFolders,
        createFolder,
        moveNoteToFolder,
        convertNoteToFolder,
        sanitizeHTML
    };

})(window);

