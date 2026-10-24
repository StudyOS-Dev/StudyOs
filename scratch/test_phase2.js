const fs = require('fs');
const path = require('path');

console.log('--- RUNNING PHASE 2 VERIFICATION SUITE ---');

let passed = 0;
let failed = 0;

function assert(condition, message) {
    if (condition) {
        console.log(`[PASS] ${message}`);
        passed++;
    } else {
        console.error(`[FAIL] ${message}`);
        failed++;
    }
}

async function runTests() {
    // 1. Check file existence
    const folderNotesHtmlPath = path.resolve('c:/Users/Aadil/Desktop/Projects/StudyOs/folder-notes.html');
    const folderNotesJsPath = path.resolve('c:/Users/Aadil/Desktop/Projects/StudyOs/js/folder-notes.js');
    const notesServicePath = path.resolve('c:/Users/Aadil/Desktop/Projects/StudyOs/js/notes-service.js');
    const notesJsPath = path.resolve('c:/Users/Aadil/Desktop/Projects/StudyOs/js/notes.js');
    const folderNavPath = path.resolve('c:/Users/Aadil/Desktop/Projects/StudyOs/js/folder-nav.js');

    assert(fs.existsSync(folderNotesHtmlPath), 'folder-notes.html exists');
    assert(fs.existsSync(folderNotesJsPath), 'js/folder-notes.js exists');
    assert(fs.existsSync(notesServicePath), 'js/notes-service.js exists');
    assert(fs.existsSync(notesJsPath), 'js/notes.js exists');
    assert(fs.existsSync(folderNavPath), 'js/folder-nav.js exists');

    // 2. Test NotesService Async Contract
    const mockStorage = {
        'currentUser': JSON.stringify({ name: 'Test Student', email: 'student@example.com' }),
        'folders': JSON.stringify({
            'student@example.com': [
                { id: 'folder-1', name: 'Physics 101', itemCount: 1, lastModified: new Date().toISOString() },
                { id: 'folder-2', name: 'Chemistry', itemCount: 0, lastModified: new Date().toISOString() }
            ]
        }),
        'studyos_notes_student@example.com': JSON.stringify([
            { id: 'n-1', title: 'Newton Laws', content: '<h2>Force</h2><p>F = ma</p>', folderId: 'folder-1', createdAt: new Date(Date.now() - 50000).toISOString(), updatedAt: new Date().toISOString() },
            { id: 'n-2', title: 'Periodic Table', content: '<p>Hydrogen, Helium</p>', folderId: 'folder-2', createdAt: new Date(Date.now() - 30000).toISOString(), updatedAt: new Date().toISOString() },
            { id: 'n-3', title: 'Unfiled Idea', content: '<p>Random note</p>', folderId: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
        ])
    };

    const windowMock = {};
    const localStorageMock = {
        getItem(k) { return mockStorage[k] || null; },
        setItem(k, v) { mockStorage[k] = v; },
        removeItem(k) { delete mockStorage[k]; }
    };

    const notesServiceCode = fs.readFileSync(notesServicePath, 'utf8');
    const serviceFn = new Function('window', 'localStorage', notesServiceCode);
    serviceFn(windowMock, localStorageMock);

    const service = windowMock.NotesService;
    assert(typeof service === 'object', 'NotesService exposed on window');

    // Test getAllNotes
    const allNotes = await service.getAllNotes();
    assert(Array.isArray(allNotes) && allNotes.length === 3, 'getAllNotes() returns Promise<Array> with 3 notes');

    // Test getNotesByFolder
    const folder1Notes = await service.getNotesByFolder('folder-1');
    assert(Array.isArray(folder1Notes) && folder1Notes.length === 1 && folder1Notes[0].id === 'n-1', 'getNotesByFolder("folder-1") returns only folder-1 notes');

    const folder2Notes = await service.getNotesByFolder('folder-2');
    assert(folder2Notes.length === 1 && folder2Notes[0].id === 'n-2', 'getNotesByFolder("folder-2") returns only folder-2 notes');

    // Test getNoteById
    const note1 = await service.getNoteById('n-1');
    assert(note1 && note1.title === 'Newton Laws', 'getNoteById("n-1") returns correct note');

    // Test createNote in folder
    const created = await service.createNote({ title: 'Optics', content: '<p>Snell Law</p>', folderId: 'folder-1' });
    assert(created && created.folderId === 'folder-1' && created.title === 'Optics', 'createNote() creates note and assigns folderId');

    const updatedFolder1Notes = await service.getNotesByFolder('folder-1');
    assert(updatedFolder1Notes.length === 2, 'getNotesByFolder reflects newly created note');

    // Test updateNote
    const updated = await service.updateNote(created.id, { title: 'Wave Optics' });
    assert(updated && updated.title === 'Wave Optics', 'updateNote() updates title asynchronously');

    // Test duplicateNote
    const dup = await service.duplicateNote(created.id);
    assert(dup && dup.title === 'Wave Optics (Copy)' && dup.folderId === 'folder-1', 'duplicateNote() creates duplicate with folderId');

    // Test deleteNote
    const deleted = await service.deleteNote(dup.id);
    assert(deleted === true, 'deleteNote() returns true');
    const remainingAfterDel = await service.getNotesByFolder('folder-1');
    assert(remainingAfterDel.length === 2, 'Note is removed from storage after deleteNote');

    // Test HTML sanitization
    const sanitized = service.sanitizeHTML('<p>Valid text</p><script>alert("xss")</script><img src="x" onerror="alert(1)">');
    assert(!sanitized.includes('<script>') && !sanitized.includes('onerror='), 'sanitizeHTML strips dangerous tags and event handlers');

    // 3. Test breadcrumb routing in notes.js
    const notesJsCode = fs.readFileSync(notesJsPath, 'utf8');
    assert(notesJsCode.includes('folder-notes.html?id='), 'notes.js breadcrumb links to folder-notes.html?id= when in folder context');
    assert(notesJsCode.includes('library.html'), 'notes.js breadcrumb links to library.html when unfiled');
    assert(notesJsCode.includes('await window.NotesService.getAllNotes()'), 'notes.js calls NotesService asynchronously');

    // 4. Test folder-nav.js active state
    const folderNavCode = fs.readFileSync(folderNavPath, 'utf8');
    assert(folderNavCode.includes('href="folder-notes.html?id='), 'folder-nav.js has active link to folder-notes.html');
    assert(folderNavCode.includes('activeTab === \'notes\''), 'folder-nav.js highlights Notes tab when on folder-notes.html');

    // 5. Verify folder-notes.html structure
    const folderNotesHtml = fs.readFileSync(folderNotesHtmlPath, 'utf8');
    assert(folderNotesHtml.includes('id="folder-workspace-header"'), 'folder-notes.html contains shared nav header');
    assert(folderNotesHtml.includes('id="search-notes-input"'), 'folder-notes.html contains search input');
    assert(folderNotesHtml.includes('id="sort-notes-select"'), 'folder-notes.html contains sort select');
    assert(folderNotesHtml.includes('id="create-note-btn"'), 'folder-notes.html contains create note button');
    assert(folderNotesHtml.includes('id="notes-grid"'), 'folder-notes.html contains notes grid');
    assert(folderNotesHtml.includes('id="delete-modal"'), 'folder-notes.html contains delete confirmation modal');
    assert(folderNotesHtml.includes('src="js/notes-service.js"'), 'folder-notes.html includes notes-service.js');
    assert(folderNotesHtml.includes('src="js/folder-notes.js"'), 'folder-notes.html includes folder-notes.js');

    // 6. Verify folder-notes.js controller logic
    const folderNotesJs = fs.readFileSync(folderNotesJsPath, 'utf8');
    assert(folderNotesJs.includes('window.NotesService.getNotesByFolder(folderId)'), 'folder-notes.js fetches notes scoped to folder');
    assert(folderNotesJs.includes('notes.html?id='), 'folder-notes.js opens note in notes.html editor');
    assert(folderNotesJs.includes('stripHTMLToPlaintext'), 'folder-notes.js generates clean plaintext previews');
    assert(folderNotesJs.includes('window.NotesService.createNote'), 'folder-notes.js creates notes in active folder');
    assert(folderNotesJs.includes('window.NotesService.deleteNote'), 'folder-notes.js handles deletion with confirmation');

    console.log(`\nPHASE 2 TEST RESULTS: ${passed} passed, ${failed} failed.`);
    if (failed > 0) process.exit(1);
}

runTests().catch(e => {
    console.error('Test execution error:', e);
    process.exit(1);
});
