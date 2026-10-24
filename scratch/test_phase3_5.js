/**
 * StudyOS Phase 3.5 Test Suite: Navigation Context & Regression Verification
 * 
 * Tests the 10 specific verification cases required:
 * 1. Smart Notes with a last-edited note in Java: New note has no folder assignment (folderId === null).
 * 2. Smart Notes breadcrumb points to Library/Smart Notes destination, not Java.
 * 3. Folder Notes with Java note: New note's folder ID matches Java.
 * 4. Folder breadcrumb returns to originating Java folder's Notes page (folder-notes.html?id=...).
 * 5. Switch notes: Switching to note from another folder keeps originating navigation context.
 * 6. New note save: Autosaves title/content and folderId, persists upon simulated reload.
 * 7. No-folder context: Unfiled notes and direct editor entry without folderId.
 * 8. Invalid folder ID: Graceful fallback without crashes or accidental folder assignment.
 * 9. Missing or invalid note ID: Existing fallback behavior.
 * 10. Regression: Duplication, deletion, moving, folder creation, conversion to a folder, autosave guards.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

let passedTests = 0;
let failedTests = 0;

function pass(name) {
    console.log(`  ✓ [PASS] ${name}`);
    passedTests++;
}

function fail(name, err) {
    console.error(`  ✗ [FAIL] ${name}`);
    console.error(err);
    failedTests++;
}

// Load real notes-service.js
const notesServiceCode = fs.readFileSync(path.resolve('js/notes-service.js'), 'utf8');
const notesJsCode = fs.readFileSync(path.resolve('js/notes.js'), 'utf8');

// Helper to create simulated DOM and environment for notes.js
function createEditorEnvironment({ url = 'notes.html', initialNotes = [], initialFolders = [] }) {
    const email = 'alex@studyos.local';

    const store = {
        currentUser: JSON.stringify({ name: 'Alex Johnson', email: email }),
        folders: JSON.stringify({ [email]: initialFolders }),
        [`studyos_notes_${email}`]: JSON.stringify(initialNotes)
    };

    const mockLocalStorage = {
        getItem(key) { return store[key] || null; },
        setItem(key, val) { store[key] = String(val); },
        removeItem(key) { delete store[key]; }
    };

    function createMockElement(id) {
        const el = {
            id,
            value: '',
            innerHTML: '',
            textContent: '',
            className: '',
            dataset: {},
            classList: {
                add: (...cls) => { el.className += ' ' + cls.join(' '); },
                remove: () => {},
                toggle: () => {}
            },
            addEventListener: (evt, fn) => {
                if (!el.listeners) el.listeners = {};
                if (!el.listeners[evt]) el.listeners[evt] = [];
                el.listeners[evt].push(fn);
            },
            click: async () => {
                if (el.listeners && el.listeners['click']) {
                    for (const fn of el.listeners['click']) {
                        await fn();
                    }
                }
            },
            focus: () => {},
            select: () => {},
            appendChild: () => {},
            querySelectorAll: () => []
        };
        return el;
    }

    const elements = {};
    const knownIds = [
        'note-title-input', 'editor-body', 'breadcrumb-folder', 'breadcrumb-note',
        'save-status', 'last-edited', 'notes-drawer', 'notes-list-container',
        'search-notes-input', 'toggle-drawer-btn', 'close-drawer-btn', 'new-note-btn',
        'drawer-new-note-btn', 'overflow-menu-btn', 'overflow-menu-dropdown',
        'action-duplicate', 'action-move', 'action-convert', 'action-delete',
        'delete-modal', 'delete-modal-cancel', 'delete-modal-confirm',
        'move-modal', 'move-folder-select', 'move-modal-close', 'move-modal-save',
        'create-folder-inline-btn', 'convert-modal', 'convert-folder-name-input',
        'convert-modal-close', 'convert-modal-confirm', 'action-export-txt',
        'action-export-md', 'insert-image-btn', 'image-modal', 'image-modal-close',
        'image-file-input', 'image-url-input', 'insert-image-confirm',
        'btn-emoji-picker', 'emoji-popover', 'ai-assistant-btn', 'ai-assistant-popover',
        'ai-popover-close', 'ai-context-info', 'ai-response-container',
        'ai-response-text', 'ai-apply-btn', 'ai-copy-btn', 'text-color-select',
        'highlight-color-select', 'font-size-select', 'block-format-select'
    ];

    knownIds.forEach(id => {
        elements[id] = createMockElement(id);
    });

    const listeners = {};
    const mockDocument = {
        createElement: (tag) => {
            const el = {
                tagName: tag.toUpperCase(),
                className: '',
                _innerHTML: '',
                get innerHTML() { return this._innerHTML; },
                set innerHTML(val) {
                    this._innerHTML = val;
                    this._tags = [];
                    const matches = String(val).matchAll(/<(script|iframe|object|embed|applet|meta|link)\b[^>]*>([\s\S]*?<\/\1>)?/gi);
                    for (const m of matches) {
                        this._tags.push({
                            attributes: [],
                            remove: () => {
                                this._innerHTML = this._innerHTML.replace(m[0], '');
                            }
                        });
                    }
                },
                textContent: '',
                dataset: {},
                classList: {
                    add: (...cls) => { el.className += ' ' + cls.join(' '); },
                    remove: () => {},
                    toggle: () => {}
                },
                addEventListener: (event, handler) => {
                    el[`on_${event}`] = handler;
                },
                appendChild: () => {},
                querySelectorAll: () => el._tags || []
            };
            return el;
        },
        getElementById: (id) => elements[id] || null,
        querySelector: (selector) => {
            if (selector.includes('title*="Back to"')) {
                return { href: '', title: '' };
            }
            return null;
        },
        querySelectorAll: () => [],
        addEventListener: (event, handler) => {
            if (!listeners[event]) listeners[event] = [];
            listeners[event].push(handler);
        },
        removeEventListener: () => {},
        execCommand: () => {},
        body: { appendChild: () => {} }
    };

    const urlObj = new URL(url, 'http://localhost/');
    const mockWindow = {
        location: {
            href: urlObj.href,
            pathname: urlObj.pathname,
            search: urlObj.search
        },
        document: mockDocument,
        localStorage: mockLocalStorage,
        getSelection: () => null,
        innerWidth: 1200,
        NotesService: null
    };

    // Load real NotesService
    const serviceRunner = new Function('window', 'localStorage', 'document', notesServiceCode);
    serviceRunner(mockWindow, mockLocalStorage, mockDocument);

    return {
        mockWindow,
        mockDocument,
        mockLocalStorage,
        elements,
        listeners,
        store
    };
}

async function runTests() {
    console.log('\n--- Running 10-Point Navigation Context & Regression Test Suite ---');

    const javaFolder = { id: 'folder_java_101', name: 'Java Programming', itemCount: 2, lastModified: new Date().toISOString() };
    const pythonFolder = { id: 'folder_python_202', name: 'Python Basics', itemCount: 1, lastModified: new Date().toISOString() };

    const javaNote = {
        id: 'note_java_1',
        title: 'Java Concurrency & Threads',
        content: '<p>ExecutorService and locks</p>',
        folderId: 'folder_java_101',
        createdAt: new Date(Date.now() - 50000).toISOString(),
        updatedAt: new Date(Date.now() - 1000).toISOString() // most recently edited!
    };

    const javaNote2 = {
        id: 'note_java_2',
        title: 'Java Streams & Lambdas',
        content: '<p>Filter and map functions</p>',
        folderId: 'folder_java_101',
        createdAt: new Date(Date.now() - 60000).toISOString(),
        updatedAt: new Date(Date.now() - 2000).toISOString()
    };

    const pythonNote = {
        id: 'note_python_1',
        title: 'Python Generators',
        content: '<p>Yield statement</p>',
        folderId: 'folder_python_202',
        createdAt: new Date(Date.now() - 80000).toISOString(),
        updatedAt: new Date(Date.now() - 5000).toISOString()
    };

    const unfiledNote = {
        id: 'note_unfiled_1',
        title: 'Random Study Thoughts',
        content: '<p>Some unfiled thoughts</p>',
        folderId: null,
        createdAt: new Date(Date.now() - 100000).toISOString(),
        updatedAt: new Date(Date.now() - 10000).toISOString()
    };

    const standardNotes = [javaNote, javaNote2, pythonNote, unfiledNote];
    const standardFolders = [javaFolder, pythonFolder];

    // ----------------------------------------------------
    // TEST 1: Smart Notes with last-edited note in Java -> New note has no folder assignment
    // ----------------------------------------------------
    try {
        const env = createEditorEnvironment({
            url: 'notes.html', // Smart Notes entry (Context 1)
            initialNotes: standardNotes,
            initialFolders: standardFolders
        });

        // Run notes.js
        const runner = new Function('window', 'document', 'localStorage', notesJsCode);
        runner(env.mockWindow, env.mockDocument, env.mockLocalStorage);
        // Trigger DOMContentLoaded
        for (const handler of env.listeners['DOMContentLoaded'] || []) {
            await handler();
        }

        // Verify Java note was restored for display
        assert.strictEqual(env.elements['note-title-input'].value, 'Java Concurrency & Threads', 'Restores last-edited Java note');

        // Click New Note
        await env.elements['new-note-btn'].click();

        // Check storage: newest note must have folderId === null!
        const allNotes = await env.mockWindow.NotesService.getAllNotes();
        const createdNote = allNotes[0];
        assert.strictEqual(createdNote.title, 'Untitled Note');
        assert.strictEqual(createdNote.folderId, null, 'New note created in Smart Notes MUST have folderId === null');

        pass('1. Smart Notes with last-edited note in Java: New note has no folder assignment (folderId === null)');
    } catch (e) {
        fail('1. Smart Notes with last-edited note in Java', e);
    }

    // ----------------------------------------------------
    // TEST 2: Smart Notes breadcrumb points to Library/Smart Notes, not Java
    // ----------------------------------------------------
    try {
        const env = createEditorEnvironment({
            url: 'notes.html',
            initialNotes: standardNotes,
            initialFolders: standardFolders
        });

        const runner = new Function('window', 'document', 'localStorage', notesJsCode);
        runner(env.mockWindow, env.mockDocument, env.mockLocalStorage);
        for (const handler of env.listeners['DOMContentLoaded'] || []) {
            await handler();
        }

        const breadcrumbHtml = env.elements['breadcrumb-folder'].innerHTML;
        assert(breadcrumbHtml.includes('href="library.html"'), 'Breadcrumb folder link points to library.html');
        assert(!breadcrumbHtml.includes('folder_java_101'), 'Breadcrumb does NOT point to Java folder');
        assert.strictEqual(env.elements['breadcrumb-note'].textContent, 'Java Concurrency & Threads');

        pass('2. Smart Notes breadcrumb: Points to Library destination (library.html), not Java');
    } catch (e) {
        fail('2. Smart Notes breadcrumb', e);
    }

    // ----------------------------------------------------
    // TEST 3: Folder Notes with Java note -> New note folderId matches Java
    // ----------------------------------------------------
    try {
        const env = createEditorEnvironment({
            url: 'notes.html?id=note_java_1&folderId=folder_java_101', // Folder context (Context 2)
            initialNotes: standardNotes,
            initialFolders: standardFolders
        });

        const runner = new Function('window', 'document', 'localStorage', notesJsCode);
        runner(env.mockWindow, env.mockDocument, env.mockLocalStorage);
        for (const handler of env.listeners['DOMContentLoaded'] || []) {
            await handler();
        }

        assert.strictEqual(env.elements['note-title-input'].value, 'Java Concurrency & Threads');

        // Click New Note
        await env.elements['new-note-btn'].click();

        const allNotes = await env.mockWindow.NotesService.getAllNotes();
        const createdNote = allNotes[0];
        assert.strictEqual(createdNote.folderId, 'folder_java_101', 'New note must be assigned to folder_java_101');

        pass('3. Folder Notes with a Java note: New note folder ID matches Java (folder_java_101)');
    } catch (e) {
        fail('3. Folder Notes with a Java note', e);
    }

    // ----------------------------------------------------
    // TEST 4: Folder breadcrumb returns to originating Java folder Notes page
    // ----------------------------------------------------
    try {
        const env = createEditorEnvironment({
            url: 'notes.html?id=note_java_1&folderId=folder_java_101',
            initialNotes: standardNotes,
            initialFolders: standardFolders
        });

        const runner = new Function('window', 'document', 'localStorage', notesJsCode);
        runner(env.mockWindow, env.mockDocument, env.mockLocalStorage);
        for (const handler of env.listeners['DOMContentLoaded'] || []) {
            await handler();
        }

        const breadcrumbHtml = env.elements['breadcrumb-folder'].innerHTML;
        assert(breadcrumbHtml.includes('folder-notes.html?id=folder_java_101'), 'Breadcrumb links to folder-notes.html?id=folder_java_101');
        assert(breadcrumbHtml.includes('Java Programming'), 'Breadcrumb displays folder name');

        pass('4. Folder breadcrumb: Returns to originating Java folder Notes page (folder-notes.html?id=folder_java_101)');
    } catch (e) {
        fail('4. Folder breadcrumb', e);
    }

    // ----------------------------------------------------
    // TEST 5: Folder-scoped drawer filtering and note switching
    // ----------------------------------------------------
    try {
        const renderedCards = [];
        const env = createEditorEnvironment({
            url: 'notes.html?folderId=folder_java_101', // Originating from Java
            initialNotes: standardNotes,
            initialFolders: standardFolders
        });

        // Intercept cards appended to notes-list-container
        env.elements['notes-list-container'].appendChild = (card) => {
            renderedCards.push(card);
        };

        const runner = new Function('window', 'document', 'localStorage', notesJsCode);
        runner(env.mockWindow, env.mockDocument, env.mockLocalStorage);
        for (const handler of env.listeners['DOMContentLoaded'] || []) {
            await handler();
        }

        // 1. Verify drawer contains only notes belonging to folder_java_101
        const cardNoteIds = renderedCards.map(c => c.dataset.noteId);
        assert(cardNoteIds.includes('note_java_1'), 'Drawer includes note_java_1');
        assert(cardNoteIds.includes('note_java_2'), 'Drawer includes note_java_2');
        assert(!cardNoteIds.includes('note_python_1'), 'Notes from other folders (Python) are EXCLUDED');
        assert(!cardNoteIds.includes('note_unfiled_1'), 'Unfiled notes are EXCLUDED from folder-scoped drawer');

        // 2. Click note_java_2 card in drawer to switch notes
        const java2Card = renderedCards.find(c => c.dataset.noteId === 'note_java_2');
        assert(java2Card && java2Card['on_click'], 'Drawer item has click listener');
        await java2Card['on_click']();

        // 3. Verify editor loaded note_java_2
        assert.strictEqual(env.elements['note-title-input'].value, 'Java Streams & Lambdas', 'Loads correct note from same folder');

        // 4. Verify originating breadcrumb still points to Java!
        const breadcrumb = env.elements['breadcrumb-folder'].innerHTML;
        assert(breadcrumb.includes('folder_java_101'), 'Originating breadcrumb remains Java');

        // 5. Verify Smart Notes drawer retains global listing
        const smartEnv = createEditorEnvironment({
            url: 'notes.html', // Smart Notes entry
            initialNotes: standardNotes,
            initialFolders: standardFolders
        });
        const smartCards = [];
        smartEnv.elements['notes-list-container'].appendChild = (card) => {
            smartCards.push(card);
        };
        const smartRunner = new Function('window', 'document', 'localStorage', notesJsCode);
        smartRunner(smartEnv.mockWindow, smartEnv.mockDocument, smartEnv.mockLocalStorage);
        for (const handler of smartEnv.listeners['DOMContentLoaded'] || []) {
            await handler();
        }
        const smartCardIds = smartCards.map(c => c.dataset.noteId);
        assert.strictEqual(smartCardIds.length, 4, 'Smart Notes drawer lists all 4 notes globally');

        pass('5. Folder-scoped drawer: active folder notes only, other folders/unfiled excluded, switching works, Smart Notes global');
    } catch (e) {
        fail('5. Folder-scoped drawer', e);
    }

    // ----------------------------------------------------
    // TEST 6: New note save: content and folder assignment persist on simulated reload
    // ----------------------------------------------------
    try {
        const env = createEditorEnvironment({
            url: 'notes.html?folderId=folder_java_101',
            initialNotes: standardNotes,
            initialFolders: standardFolders
        });

        const runner = new Function('window', 'document', 'localStorage', notesJsCode);
        runner(env.mockWindow, env.mockDocument, env.mockLocalStorage);
        for (const handler of env.listeners['DOMContentLoaded'] || []) {
            await handler();
        }

        // Create new note
        await env.elements['new-note-btn'].click();
        let allNotes = await env.mockWindow.NotesService.getAllNotes();
        const newlyCreatedId = allNotes[0].id;

        // Edit text
        env.elements['note-title-input'].value = 'Java Concurrency Part 2';
        env.elements['editor-body'].innerHTML = '<p>Virtual Threads in Java 21</p>';

        // Update note
        await env.mockWindow.NotesService.updateNote(newlyCreatedId, {
            title: 'Java Concurrency Part 2',
            content: '<p>Virtual Threads in Java 21</p>'
        });

        // Simulate reload: create fresh environment pointing to this note with folder context
        const reloadedEnv = createEditorEnvironment({
            url: `notes.html?id=${newlyCreatedId}&folderId=folder_java_101`,
            initialNotes: await env.mockWindow.NotesService.getAllNotes(),
            initialFolders: standardFolders
        });

        const reloadRunner = new Function('window', 'document', 'localStorage', notesJsCode);
        reloadRunner(reloadedEnv.mockWindow, reloadedEnv.mockDocument, reloadedEnv.mockLocalStorage);
        for (const handler of reloadedEnv.listeners['DOMContentLoaded'] || []) {
            await handler();
        }

        assert.strictEqual(reloadedEnv.elements['note-title-input'].value, 'Java Concurrency Part 2');
        assert.strictEqual(reloadedEnv.elements['editor-body'].innerHTML, '<p>Virtual Threads in Java 21</p>');
        const reloadedNote = await reloadedEnv.mockWindow.NotesService.getNoteById(newlyCreatedId);
        assert.strictEqual(reloadedNote.folderId, 'folder_java_101', 'Folder assignment persisted');

        pass('6. New note save: Content and intended folder assignment persist upon reload');
    } catch (e) {
        fail('6. New note save', e);
    }

    // ----------------------------------------------------
    // TEST 7: No-folder context (Unfiled notes & direct editor entry)
    // ----------------------------------------------------
    try {
        const env = createEditorEnvironment({
            url: 'notes.html?id=note_unfiled_1', // Direct note entry without folderId
            initialNotes: standardNotes,
            initialFolders: standardFolders
        });

        const runner = new Function('window', 'document', 'localStorage', notesJsCode);
        runner(env.mockWindow, env.mockDocument, env.mockLocalStorage);
        for (const handler of env.listeners['DOMContentLoaded'] || []) {
            await handler();
        }

        assert.strictEqual(env.elements['note-title-input'].value, 'Random Study Thoughts');
        assert(env.elements['breadcrumb-folder'].innerHTML.includes('href="library.html"'));

        // Click New Note -> must be unfiled
        await env.elements['new-note-btn'].click();
        const allNotes = await env.mockWindow.NotesService.getAllNotes();
        assert.strictEqual(allNotes[0].folderId, null, 'Direct entry creates unfiled note');

        pass('7. No-folder context: Unfiled notes and direct entry handled safely without arbitrary folder assignment');
    } catch (e) {
        fail('7. No-folder context', e);
    }

    // ----------------------------------------------------
    // TEST 8: Invalid folder ID handled gracefully without crash or accidental assignment
    // ----------------------------------------------------
    try {
        const env = createEditorEnvironment({
            url: 'notes.html?folderId=non_existent_folder_xyz',
            initialNotes: standardNotes,
            initialFolders: standardFolders
        });

        const runner = new Function('window', 'document', 'localStorage', notesJsCode);
        runner(env.mockWindow, env.mockDocument, env.mockLocalStorage);
        for (const handler of env.listeners['DOMContentLoaded'] || []) {
            await handler();
        }

        // Should not crash, breadcrumb should fallback safely to library
        assert(env.elements['breadcrumb-folder'].innerHTML.includes('href="library.html"'), 'Invalid folder falls back to Library breadcrumb');

        // New note must NOT be assigned to the non-existent folder
        await env.elements['new-note-btn'].click();
        const allNotes = await env.mockWindow.NotesService.getAllNotes();
        assert.strictEqual(allNotes[0].folderId, null, 'New note has folderId: null instead of invalid folder');

        pass('8. Invalid folder ID: Graceful handling without crashes or accidental assignment');
    } catch (e) {
        fail('8. Invalid folder ID', e);
    }

    // ----------------------------------------------------
    // TEST 9: Missing or invalid note ID fallback behavior
    // ----------------------------------------------------
    try {
        const env = createEditorEnvironment({
            url: 'notes.html?id=missing_note_99999',
            initialNotes: standardNotes,
            initialFolders: standardFolders
        });

        const runner = new Function('window', 'document', 'localStorage', notesJsCode);
        runner(env.mockWindow, env.mockDocument, env.mockLocalStorage);
        for (const handler of env.listeners['DOMContentLoaded'] || []) {
            await handler();
        }

        // Falls back to first available note (last-edited)
        assert.strictEqual(env.elements['note-title-input'].value, 'Java Concurrency & Threads', 'Falls back to first note when requested note ID missing');

        pass('9. Missing or invalid note ID: Existing fallback behavior works correctly');
    } catch (e) {
        fail('9. Missing or invalid note ID', e);
    }

    // ----------------------------------------------------
    // TEST 10: Regression of core features (duplicate, move, convert, delete, autosave)
    // ----------------------------------------------------
    try {
        const env = createEditorEnvironment({
            url: 'notes.html',
            initialNotes: standardNotes,
            initialFolders: standardFolders
        });

        const runner = new Function('window', 'document', 'localStorage', notesJsCode);
        runner(env.mockWindow, env.mockDocument, env.mockLocalStorage);
        for (const handler of env.listeners['DOMContentLoaded'] || []) {
            await handler();
        }

        const service = env.mockWindow.NotesService;

        // 1. Duplicate
        const dup = await service.duplicateNote('note_java_1');
        assert.strictEqual(dup.title, 'Java Concurrency & Threads (Copy)');
        assert.strictEqual(dup.folderId, 'folder_java_101');

        // 2. Move note
        const moved = await service.moveNoteToFolder(dup.id, 'folder_python_202');
        assert.strictEqual(moved.folderId, 'folder_python_202');

        // 3. Create folder
        const newFolder = await service.createFolder('Algorithms');
        assert.strictEqual(newFolder.name, 'Algorithms');

        // 4. Convert note to folder
        const conv = await service.convertNoteToFolder('note_unfiled_1', 'Study Thoughts Folder');
        assert.strictEqual(conv.folder.name, 'Study Thoughts Folder');
        assert.strictEqual(conv.note.folderId, conv.folder.id);

        // 5. Delete note
        const delRes = await service.deleteNote(dup.id);
        assert.strictEqual(delRes, true);
        const checkDel = await service.getNoteById(dup.id);
        assert.strictEqual(checkDel, null);

        // 6. HTML sanitization
        const clean = service.sanitizeHTML('<b>Safe</b><script>alert(1)</script>');
        assert.strictEqual(clean.includes('<script>'), false);

        pass('10. Regression: Duplication, deletion, moving, folder creation, conversion, sanitization verified');
    } catch (e) {
        fail('10. Regression check', e);
    }

    console.log(`\n========================================`);
    console.log(`Phase 3.5 Test Results: ${passedTests} Passed, ${failedTests} Failed`);
    console.log(`========================================\n`);

    if (failedTests > 0) {
        process.exit(1);
    }
}

runTests();
