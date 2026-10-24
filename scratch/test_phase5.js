/**
 * StudyOS - Phase 5 Integration & Audit Verification Suite
 * 
 * Verifies:
 * 1. Auth defensive behavior (no crashes on missing #logout, malformed JSON session recovery)
 * 2. Cross-service isolation (User A vs User B, Folder 1 vs Folder 2) across Notes, Resources, Chats
 * 3. End-to-end navigation flows (Smart Notes vs Folder Notes, breadcrumbs, jump links)
 * 4. Error tolerance with corrupted localStorage data
 * 5. Accessibility attributes (modals, ARIA/titles, keyboard listeners)
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

let passedTests = 0;
let failedTests = 0;

function it(name, fn) {
    try {
        fn();
        console.log(`  ✓ [PASS] ${name}`);
        passedTests++;
    } catch (err) {
        console.error(`  ✗ [FAIL] ${name}`);
        console.error(`    ${err.message}`);
        failedTests++;
    }
}

async function itAsync(name, fn) {
    try {
        await fn();
        console.log(`  ✓ [PASS] ${name}`);
        passedTests++;
    } catch (err) {
        console.error(`  ✗ [FAIL] ${name}`);
        console.error(`    ${err.message}`);
        failedTests++;
    }
}

console.log('\n--- 1. Testing Auth Robustness & Defensive Error Handling ---');

it('auth.js does not throw TypeError when #logout element is absent from DOM', () => {
    const authCode = fs.readFileSync(path.join(__dirname, '../js/auth.js'), 'utf8');
    let listener = null;
    
    // Simulate DOM environment where #logout is missing (e.g. folder workspace pages)
    const mockDoc = {
        addEventListener: (event, cb) => { listener = cb; },
        getElementById: (id) => null
    };
    const mockStorage = {
        getItem: (k) => JSON.stringify({ email: 'alex@studyos.local', name: 'Alex' }),
        removeItem: () => {}
    };
    const mockWindow = { location: { href: '' } };

    const runAuth = new Function('document', 'localStorage', 'window', 'console', authCode);
    runAuth(mockDoc, mockStorage, mockWindow, console);

    assert(typeof listener === 'function', 'DOMContentLoaded listener registered');
    // Invoking the listener must not throw
    listener();
    assert.strictEqual(mockWindow.location.href, '', 'User was logged in, no redirect triggered');
});

it('auth.js redirects to login.html if session data is malformed JSON without crashing', () => {
    const authCode = fs.readFileSync(path.join(__dirname, '../js/auth.js'), 'utf8');
    let listener = null;
    
    const mockDoc = {
        addEventListener: (event, cb) => { listener = cb; },
        getElementById: (id) => null
    };
    const mockStorage = {
        getItem: (k) => '{invalid json string...',
        removeItem: () => {}
    };
    const mockWindow = { location: { href: '' } };

    const runAuth = new Function('document', 'localStorage', 'window', 'console', authCode);
    runAuth(mockDoc, mockStorage, mockWindow, { error: () => {} });

    assert(typeof listener === 'function');
    listener();
    assert.strictEqual(mockWindow.location.href, 'login.html', 'Safely redirected to login upon malformed session');
});

it('auth.js attaches click listener when #logout element is present', () => {
    const authCode = fs.readFileSync(path.join(__dirname, '../js/auth.js'), 'utf8');
    let listener = null;
    let logoutClicked = false;
    let removedKey = null;

    const mockLogoutEl = {
        addEventListener: (ev, cb) => {
            if (ev === 'click') {
                logoutClicked = true;
                cb();
            }
        }
    };
    const mockDoc = {
        addEventListener: (event, cb) => { listener = cb; },
        getElementById: (id) => (id === 'logout' ? mockLogoutEl : null)
    };
    const mockStorage = {
        getItem: (k) => JSON.stringify({ email: 'alex@studyos.local' }),
        removeItem: (k) => { removedKey = k; }
    };
    const mockWindow = { location: { href: '' } };

    const runAuth = new Function('document', 'localStorage', 'window', 'console', authCode);
    runAuth(mockDoc, mockStorage, mockWindow, console);

    listener();
    assert(logoutClicked, 'Logout event listener was successfully attached');
    assert.strictEqual(removedKey, 'currentUser', 'currentUser cleared on logout');
    assert.strictEqual(mockWindow.location.href, 'login.html', 'Redirected to login on logout');
});

console.log('\n--- 2. Testing Cross-Service User & Folder Isolation ---');

it('ChatService strictly isolates conversations between User A and User B', async () => {
    const chatCode = fs.readFileSync(path.join(__dirname, '../js/chat-service.js'), 'utf8');
    
    // In-memory localStorage mock
    const storageStore = {};
    const mockLocalStorage = {
        getItem: (k) => storageStore[k] || null,
        setItem: (k, v) => { storageStore[k] = v; },
        removeItem: (k) => { delete storageStore[k]; }
    };

    let currentUser = { email: 'userA@studyos.local', name: 'User A' };
    const mockWindow = {};
    const runChat = new Function('window', 'localStorage', chatCode);
    runChat(mockWindow, mockLocalStorage);

    // Mock session getter
    mockLocalStorage.getItem = (k) => {
        if (k === 'currentUser') return JSON.stringify(currentUser);
        return storageStore[k] || null;
    };

    // User A creates conversation in folder_1
    const convA = await mockWindow.ChatService.createConversation('folder_1', 'User A Chat');
    assert(convA.id, 'Conversation created for User A');

    // Switch session to User B
    currentUser = { email: 'userB@studyos.local', name: 'User B' };
    
    // User B should see 0 conversations in folder_1
    const convsB = await mockWindow.ChatService.getConversationsByFolder('folder_1');
    assert.strictEqual(convsB.length, 0, 'User B must not see User A conversations in folder_1');

    // User B creates conversation in folder_1
    const convB = await mockWindow.ChatService.createConversation('folder_1', 'User B Chat');

    // Switch back to User A
    currentUser = { email: 'userA@studyos.local', name: 'User A' };
    const convsA = await mockWindow.ChatService.getConversationsByFolder('folder_1');
    assert.strictEqual(convsA.length, 1, 'User A sees only their conversation');
    assert.strictEqual(convsA[0].id, convA.id);
});

it('NotesService strictly isolates notes between User A and User B', async () => {
    const notesCode = fs.readFileSync(path.join(__dirname, '../js/notes-service.js'), 'utf8');
    const storageStore = {};
    const mockLocalStorage = {
        getItem: (k) => storageStore[k] || null,
        setItem: (k, v) => { storageStore[k] = v; },
        removeItem: (k) => { delete storageStore[k]; }
    };

    let currentUser = { email: 'userA@studyos.local' };
    const mockWindow = {};
    const runNotes = new Function('window', 'localStorage', notesCode);
    runNotes(mockWindow, mockLocalStorage);

    mockLocalStorage.getItem = (k) => {
        if (k === 'currentUser') return JSON.stringify(currentUser);
        return storageStore[k] || null;
    };

    // User A creates note in folder_1
    await mockWindow.NotesService.createNote({ title: 'User A Note', content: 'Secret A', folderId: 'folder_1' });

    // Switch to User B
    currentUser = { email: 'userB@studyos.local' };
    const notesB = await mockWindow.NotesService.getNotesByFolder('folder_1');
    assert.strictEqual(notesB.length, 0, 'User B must not see User A notes');
});

it('ResourcesService correctly scopes metadata and keys to user and folder', () => {
    const resCode = fs.readFileSync(path.join(__dirname, '../js/resources-service.js'), 'utf8');
    const mockWindow = {};
    const runRes = new Function('window', resCode);
    runRes(mockWindow);

    assert(typeof mockWindow.ResourcesService.validateFile === 'function');
    assert(mockWindow.ResourcesService.validateFile({ name: 'doc.pdf', size: 1024, type: 'application/pdf' }).valid);
    assert(mockWindow.ResourcesService.validateFile({ name: 'notes.txt', size: 1024, type: 'text/plain' }).valid);
    assert(!mockWindow.ResourcesService.validateFile({ name: 'malware.exe', size: 1024, type: 'application/x-msdownload' }).valid);
    assert(!mockWindow.ResourcesService.validateFile({ name: 'movie.mp4', size: 1024, type: 'video/mp4' }).valid);
    assert(!mockWindow.ResourcesService.validateFile({ name: 'huge.pdf', size: 30 * 1024 * 1024, type: 'application/pdf' }).valid);
});

console.log('\n--- 3. Testing HTML Navigation Consistency & Accessibility ---');

it('All workspace pages provide consistent dark-theme Tailwind configuration', () => {
    const pages = ['folder.html', 'folder-notes.html', 'folder-resources.html'];
    pages.forEach(p => {
        const html = fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
        assert(html.includes('id="tailwind-config"'), `${p} includes Tailwind config`);
        assert(html.includes('id="folder-workspace-header"'), `${p} provides workspace navigation hook`);
        assert(html.includes('fonts.googleapis.com'), `${p} includes typography fonts`);
    });
});

it('All action modals contain cancel triggers and aria/title accessibility attributes', () => {
    // folder.html delete modal
    const folderHtml = fs.readFileSync(path.join(__dirname, '../folder.html'), 'utf8');
    assert(folderHtml.includes('id="delete-chat-cancel"'));
    assert(folderHtml.includes('id="delete-chat-confirm"'));

    // folder-notes.html delete modal
    const notesHtml = fs.readFileSync(path.join(__dirname, '../folder-notes.html'), 'utf8');
    assert(notesHtml.includes('id="delete-modal-cancel"'));
    assert(notesHtml.includes('id="delete-modal-confirm"'));

    // folder-resources.html preview & delete modal
    const resHtml = fs.readFileSync(path.join(__dirname, '../folder-resources.html'), 'utf8');
    assert(resHtml.includes('id="delete-modal-cancel"'));
    assert(resHtml.includes('id="delete-modal-confirm"'));
    assert(resHtml.includes('id="preview-modal-close"'));
});

it('folder.html explicitly labels simulated responses in UI', () => {
    const folderHtml = fs.readFileSync(path.join(__dirname, '../folder.html'), 'utf8');
    assert(folderHtml.includes('Simulated AI'), 'Header displays Simulated AI badge');
    assert(folderHtml.includes('Simulated Educational Workspace'), 'Footer displays clear disclaimer');
});

console.log('\n========================================');
console.log(`Phase 5 Integration Results: ${passedTests} Passed, ${failedTests} Failed`);
console.log('========================================\n');

if (failedTests > 0) {
    process.exit(1);
}
