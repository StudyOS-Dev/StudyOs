/**
 * StudyOS - Folder AI Chat Data Service (Client-Side Scoped Storage)
 * 
 * Provides asynchronous persistence for workspace chat conversations and messages.
 * All chat records are stored in localStorage scoped strictly by user email and folder ID.
 * Assistant replies are simulated mock responses, clearly flagged with `isSimulated: true`.
 * 
 * Storage Key Format:
 *   studyos_chats_<userEmail>
 */

(function (window) {
    'use strict';

    // Helper: Get active user email
    function getUserEmail() {
        try {
            const user = JSON.parse(localStorage.getItem('currentUser'));
            return user && user.email ? user.email : 'guest@studyos.local';
        } catch (e) {
            return 'guest@studyos.local';
        }
    }

    // Helper: Get user's storage key
    function getChatStorageKey() {
        return `studyos_chats_${getUserEmail()}`;
    }

    // Defensive validation for stored conversation objects
    function isValidConversation(conv) {
        return (
            conv &&
            typeof conv === 'object' &&
            typeof conv.id === 'string' &&
            typeof conv.folderId === 'string' &&
            typeof conv.userEmail === 'string' &&
            Array.isArray(conv.messages)
        );
    }

    // Internal raw read
    function readRawConversations() {
        const key = getChatStorageKey();
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) return [];
            return parsed.filter(isValidConversation);
        } catch (e) {
            console.error('StudyOS: Error reading chat data from storage:', e);
            return [];
        }
    }

    // Internal raw write
    function writeRawConversations(conversations) {
        const key = getChatStorageKey();
        try {
            localStorage.setItem(key, JSON.stringify(conversations));
        } catch (e) {
            console.error('StudyOS: Error persisting chat data:', e);
            if (e.name === 'QuotaExceededError') {
                throw new Error('Local storage quota reached while saving chat.');
            }
            throw e;
        }
    }

    /**
     * Retrieve all conversations for a specific folder and the active user.
     * @param {string} folderId
     * @returns {Promise<Array<Object>>}
     */
    async function getConversationsByFolder(folderId) {
        if (!folderId) return Promise.resolve([]);
        const email = getUserEmail();
        const all = readRawConversations();
        const folderConvs = all.filter(c => c.folderId === folderId && c.userEmail === email);
        // Sort by updatedAt descending
        folderConvs.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
        return Promise.resolve(folderConvs);
    }

    /**
     * Retrieve a specific conversation by ID.
     * @param {string} conversationId
     * @returns {Promise<Object|null>}
     */
    async function getConversationById(conversationId) {
        if (!conversationId) return Promise.resolve(null);
        const email = getUserEmail();
        const all = readRawConversations();
        const found = all.find(c => c.id === conversationId && c.userEmail === email);
        return Promise.resolve(found || null);
    }

    /**
     * Create a new conversation in a folder.
     * @param {string} folderId
     * @param {string} [title="New Chat"]
     * @returns {Promise<Object>}
     */
    async function createConversation(folderId, title = 'New Chat') {
        if (!folderId) {
            throw new Error('A valid folder ID is required to create a conversation.');
        }

        const now = new Date().toISOString();
        const newConv = {
            id: 'conv_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8),
            userEmail: getUserEmail(),
            folderId: folderId,
            title: title.trim() || 'New Chat',
            createdAt: now,
            updatedAt: now,
            messages: []
        };

        const all = readRawConversations();
        all.unshift(newConv);
        writeRawConversations(all);

        return Promise.resolve(newConv);
    }

    /**
     * Add a message to an existing conversation.
     * @param {string} conversationId
     * @param {string} role 'user' | 'assistant' | 'system'
     * @param {string} content
     * @param {boolean} [isSimulated=false]
     * @returns {Promise<Object>} The added message
     */
    async function addMessage(conversationId, role, content, isSimulated = false) {
        if (!conversationId) throw new Error('Conversation ID required.');
        if (!content || !content.trim()) throw new Error('Message content cannot be empty.');

        const all = readRawConversations();
        const convIndex = all.findIndex(c => c.id === conversationId && c.userEmail === getUserEmail());
        if (convIndex === -1) {
            throw new Error('Conversation not found.');
        }

        const conv = all[convIndex];
        const now = new Date().toISOString();

        const message = {
            id: 'msg_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
            role: role,
            content: content.trim(),
            timestamp: now,
            isSimulated: Boolean(isSimulated)
        };

        conv.messages.push(message);
        conv.updatedAt = now;

        // Auto-update conversation title from first user message if still default
        if (role === 'user' && (conv.title === 'New Chat' || !conv.title)) {
            const previewTitle = content.trim().slice(0, 32);
            conv.title = previewTitle + (content.length > 32 ? '...' : '');
        }

        // Move active conversation to top of list
        all.splice(convIndex, 1);
        all.unshift(conv);

        writeRawConversations(all);
        return Promise.resolve(message);
    }

    /**
     * Delete a conversation by ID.
     * @param {string} conversationId
     * @returns {Promise<boolean>}
     */
    async function deleteConversation(conversationId) {
        if (!conversationId) return Promise.resolve(false);
        const email = getUserEmail();
        const all = readRawConversations();
        const filtered = all.filter(c => !(c.id === conversationId && c.userEmail === email));
        writeRawConversations(filtered);
        return Promise.resolve(true);
    }

    /**
     * Clear all conversations in a folder.
     * @param {string} folderId
     * @returns {Promise<boolean>}
     */
    async function clearFolderConversations(folderId) {
        if (!folderId) return Promise.resolve(false);
        const email = getUserEmail();
        const all = readRawConversations();
        const filtered = all.filter(c => !(c.folderId === folderId && c.userEmail === email));
        writeRawConversations(filtered);
        return Promise.resolve(true);
    }

    /**
     * Generate a simulated mock educational response.
     * Explicitly marked as simulated; does not call external APIs.
     * @param {string} query
     * @param {string} [folderName='this subject']
     * @returns {Promise<string>}
     */
    async function generateMockResponse(query, folderName = 'this subject') {
        const lower = (query || '').toLowerCase();

        // Simulate slight network delay for realism (350ms)
        await new Promise(r => setTimeout(r, 350));

        if (lower.includes('quiz') || lower.includes('practice') || lower.includes('question')) {
            return `Here is a practice recall question on **${folderName}**:\n\n` +
                `**Question:** Which core principle is most fundamental when structuring solutions in ${folderName}?\n` +
                `• A) Maximizing complexity before testing\n` +
                `• B) Clear separation of concerns and step-by-step verification\n` +
                `• C) Relying on unverified assumptions\n\n` +
                `*Correct Answer: B. Breaking problems into modular components ensures maintainability and predictable outcomes.*`;
        }

        if (lower.includes('flashcard') || lower.includes('term') || lower.includes('concept')) {
            return `Here are key study concepts for **${folderName}**:\n\n` +
                `1. **Core Abstraction:** Encapsulating fundamental principles into reusable components.\n` +
                `2. **State Management:** Tracking predictable data flow across workspace actions.\n` +
                `3. **Verification Loop:** Validating assumptions continuously with automated tests.`;
        }

        if (lower.includes('summar') || lower.includes('overview') || lower.includes('explain')) {
            return `Here is a structured overview of **${folderName}** regarding "${query}":\n\n` +
                `• **Key Idea:** Focus on structured fundamentals, active recall, and clean organization.\n` +
                `• **Practical Application:** Connect lecture materials directly with your folder notes and resources.\n` +
                `• **Recommended Next Step:** Create a dedicated note in the Notes workspace to capture your personalized synthesis.`;
        }

        return `Here is a study breakdown for your query on **${folderName}**:\n\n` +
            `"${query}"\n\n` +
            `• **Context:** In this workspace, concepts build progressively from core definitions to practical application.\n` +
            `• **Study Tip:** Review your uploaded folder resources and notes to reinforce these principles.\n` +
            `• Would you like me to generate a practice quiz or summarize your recent study items next?`;
    }

    // Expose public API
    window.ChatService = {
        getConversationsByFolder,
        getConversationById,
        createConversation,
        addMessage,
        deleteConversation,
        clearFolderConversations,
        generateMockResponse,
        getChatStorageKey
    };

})(typeof window !== 'undefined' ? window : this);
