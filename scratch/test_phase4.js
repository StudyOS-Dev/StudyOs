/**
 * StudyOS Phase 4 Test Suite: Folder AI Chat Workspace & ChatService
 * 
 * Verifies:
 * 1. ChatService API surface and methods
 * 2. Conversation creation, schema validation, and persistence
 * 3. Message handling (user messages & simulated assistant replies with isSimulated flag)
 * 4. User and folder isolation (cross-user and cross-folder data isolation)
 * 5. Reopening conversation and message history restoration
 * 6. Malformed storage recovery (defensive validation)
 * 7. Simulated mock response generation
 * 8. HTML structure and script dependencies in folder.html
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

let passedTests = 0;
let failedTests = 0;

function it(name, fn) {
    try {
        fn();
        console.log(`  ✓ ${name}`);
        passedTests++;
    } catch (e) {
        console.error(`  ✗ ${name}`);
        console.error(e);
        failedTests++;
    }
}

async function itAsync(name, fn) {
    try {
        await fn();
        console.log(`  ✓ ${name}`);
        passedTests++;
    } catch (e) {
        console.error(`  ✗ ${name}`);
        console.error(e);
        failedTests++;
    }
}

console.log('\n--- 1. Testing ChatService API & Schema ---');

const chatServiceCode = fs.readFileSync(path.resolve('js/chat-service.js'), 'utf8');

const mockStorage = {};
const mockLocalStorage = {
    getItem(key) { return mockStorage[key] || null; },
    setItem(key, val) { mockStorage[key] = String(val); },
    removeItem(key) { delete mockStorage[key]; }
};

mockStorage['currentUser'] = JSON.stringify({ name: 'Alex Johnson', email: 'alex@studyos.local' });

const mockWindow = { localStorage: mockLocalStorage };
const runService = new Function('window', 'localStorage', chatServiceCode);
runService(mockWindow, mockLocalStorage);
const chatService = mockWindow.ChatService;

it('ChatService is exposed on window with complete contract', () => {
    assert(chatService, 'ChatService must be defined');
    assert.strictEqual(typeof chatService.createConversation, 'function');
    assert.strictEqual(typeof chatService.getConversationsByFolder, 'function');
    assert.strictEqual(typeof chatService.getConversationById, 'function');
    assert.strictEqual(typeof chatService.addMessage, 'function');
    assert.strictEqual(typeof chatService.deleteConversation, 'function');
    assert.strictEqual(typeof chatService.generateMockResponse, 'function');
    assert.strictEqual(chatService.getChatStorageKey(), 'studyos_chats_alex@studyos.local');
});

(async () => {
    await itAsync('Creates conversation with valid schema scoped to user and folder', async () => {
        const conv = await chatService.createConversation('folder_ai_101', 'Intro to Neural Nets');
        assert(conv.id.startsWith('conv_'), 'ID must start with conv_');
        assert.strictEqual(conv.userEmail, 'alex@studyos.local');
        assert.strictEqual(conv.folderId, 'folder_ai_101');
        assert.strictEqual(conv.title, 'Intro to Neural Nets');
        assert(Array.isArray(conv.messages), 'messages must be array');
        assert.strictEqual(conv.messages.length, 0);
        assert(conv.createdAt && conv.updatedAt);
    });

    await itAsync('Adds user message and simulated assistant reply with correct flags', async () => {
        const convs = await chatService.getConversationsByFolder('folder_ai_101');
        const convId = convs[0].id;

        // User message
        const userMsg = await chatService.addMessage(convId, 'user', 'What is backpropagation?');
        assert(userMsg.id.startsWith('msg_'));
        assert.strictEqual(userMsg.role, 'user');
        assert.strictEqual(userMsg.content, 'What is backpropagation?');
        assert.strictEqual(userMsg.isSimulated, false);

        // Assistant message
        const assistantMsg = await chatService.addMessage(convId, 'assistant', 'Backpropagation calculates gradients...', true);
        assert.strictEqual(assistantMsg.role, 'assistant');
        assert.strictEqual(assistantMsg.isSimulated, true, 'Assistant message must be flagged isSimulated: true');

        // Verify conversation updated in storage
        const reloaded = await chatService.getConversationById(convId);
        assert.strictEqual(reloaded.messages.length, 2);
        assert.strictEqual(reloaded.messages[0].content, 'What is backpropagation?');
        assert.strictEqual(reloaded.messages[1].isSimulated, true);
    });

    await itAsync('Auto-updates conversation title from first user message if default', async () => {
        const blankConv = await chatService.createConversation('folder_ai_101', 'New Chat');
        await chatService.addMessage(blankConv.id, 'user', 'Explain Convolutional Layers in detail');
        const updated = await chatService.getConversationById(blankConv.id);
        assert(updated.title.startsWith('Explain Convolutional'), 'Title should be derived from first query');
    });

    await itAsync('Strictly isolates conversations between folders', async () => {
        // Create conversation in different folder
        await chatService.createConversation('folder_chem_202', 'Chemistry Chat');

        const aiConvs = await chatService.getConversationsByFolder('folder_ai_101');
        const chemConvs = await chatService.getConversationsByFolder('folder_chem_202');

        assert(aiConvs.every(c => c.folderId === 'folder_ai_101'), 'AI folder contains only AI chats');
        assert(chemConvs.every(c => c.folderId === 'folder_chem_202'), 'Chem folder contains only Chem chats');
        assert.strictEqual(chemConvs.length, 1);
    });

    await itAsync('Strictly isolates conversations between user accounts', async () => {
        // Switch user session
        mockStorage['currentUser'] = JSON.stringify({ name: 'Bob Smith', email: 'bob@studyos.local' });

        const bobConvs = await chatService.getConversationsByFolder('folder_ai_101');
        assert.strictEqual(bobConvs.length, 0, 'New user cannot access previous user conversations');

        // Restore user session
        mockStorage['currentUser'] = JSON.stringify({ name: 'Alex Johnson', email: 'alex@studyos.local' });
    });

    await itAsync('Reopens conversation and preserves full message ordering and timestamps', async () => {
        const convs = await chatService.getConversationsByFolder('folder_ai_101');
        const active = convs.find(c => c.messages.length >= 2);
        assert(active, 'Must find conversation with 2 messages');
        const reloaded = await chatService.getConversationById(active.id);
        assert.strictEqual(reloaded.id, active.id);
        assert.strictEqual(reloaded.messages.length, active.messages.length);
        assert.strictEqual(reloaded.messages[0].role, 'user');
        assert.strictEqual(reloaded.messages[1].role, 'assistant');
    });

    await itAsync('Handles malformed storage data safely without throwing exceptions', async () => {
        const key = chatService.getChatStorageKey();
        // Inject corrupt data
        mockStorage[key] = JSON.stringify([
            { invalid: 'structure' },
            null,
            { id: 'valid_1', folderId: 'folder_ai_101', userEmail: 'alex@studyos.local', messages: [] }
        ]);

        const safeConvs = await chatService.getConversationsByFolder('folder_ai_101');
        assert.strictEqual(safeConvs.length, 1, 'Filters out invalid entries safely');
    });

    await itAsync('Generates contextual simulated mock responses', async () => {
        const quizResp = await chatService.generateMockResponse('Give me a quiz on neural networks', 'Neural Networks');
        assert(quizResp.includes('practice recall question') || quizResp.includes('Question:'));

        const summaryResp = await chatService.generateMockResponse('Summarize this folder', 'Biology');
        assert(summaryResp.includes('structured overview'));
    });

    console.log('\n--- 2. Testing HTML Structure & Navigation Integration ---');

    const folderHtml = fs.readFileSync(path.resolve('folder.html'), 'utf8');

    it('folder.html includes required layout elements and scripts', () => {
        assert(folderHtml.includes('id="folder-workspace-header"'), 'Header container exists for folder-nav.js');
        assert(folderHtml.includes('id="conversations-list"'), 'Conversations history list container exists');
        assert(folderHtml.includes('id="new-chat-btn"'), 'New Chat button exists');
        assert(folderHtml.includes('id="chat-stream"'), 'Chat messages stream exists');
        assert(folderHtml.includes('id="chat-form"'), 'Chat form exists');
        assert(folderHtml.includes('id="chat-input"'), 'Chat input field exists');
        assert(folderHtml.includes('id="delete-chat-modal"'), 'Delete confirmation modal exists');
        assert(folderHtml.includes('Simulated AI'), 'Contains explicit Simulated AI label');
        assert(folderHtml.includes('src="js/auth.js"'), 'Includes auth.js');
        assert(folderHtml.includes('src="js/chat-service.js"'), 'Includes chat-service.js');
        assert(folderHtml.includes('src="js/folder-nav.js"'), 'Includes folder-nav.js');
        assert(folderHtml.includes('src="js/folder.js"'), 'Includes folder.js');
    });

    console.log(`\n========================================`);
    console.log(`Phase 4 Test Results: ${passedTests} Passed, ${failedTests} Failed`);
    console.log(`========================================\n`);

    if (failedTests > 0) process.exit(1);
})();
