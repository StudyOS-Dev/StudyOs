/**
 * StudyOS - Folder AI Chat Data Service (Backend API Integration)
 * 
 * Provides asynchronous persistence for workspace chat conversations and messages
 * backed by MongoDB Atlas. All operations are authenticated via session cookies
 * and scoped strictly to the authenticated user and folder on the server.
 * 
 * Assistant replies are simulated mock responses, clearly flagged with `isSimulated: true`.
 * 
 * Endpoints:
 * - GET    /api/folders/:folderId/conversations
 * - POST   /api/folders/:folderId/conversations
 * - GET    /api/conversations/:id
 * - POST   /api/conversations/:id/messages
 * - PATCH  /api/conversations/:id
 * - DELETE /api/conversations/:id
 */

(function (window) {
    'use strict';

    // In-memory conversation cache to avoid unnecessary network roundtrips
    const conversationCache = new Map();

    /**
     * Helper to safely extract error message from API response
     */
    async function extractErrorMessage(response, defaultMsg) {
        try {
            const errData = await response.json();
            return errData.message || defaultMsg;
        } catch (e) {
            return defaultMsg;
        }
    }

    /**
     * Normalize a conversation object from the server to guarantee uniform client structure
     */
    function normalizeConversation(c) {
        if (!c) return null;
        return {
            id: c.id || (c._id ? c._id.toString() : ''),
            folderId: c.folderId || (c.folder ? c.folder.toString() : ''),
            title: c.title || 'New Chat',
            titleManuallySet: Boolean(c.titleManuallySet),
            messageCount: typeof c.messageCount === 'number'
                ? c.messageCount
                : (Array.isArray(c.messages) ? c.messages.length : 0),
            attachments: Array.isArray(c.attachments) ? c.attachments.map(normalizeAttachment).filter(Boolean) : [],
            messages: Array.isArray(c.messages) ? c.messages.map(normalizeMessage) : [],
            createdAt: c.createdAt,
            updatedAt: c.updatedAt
        };
    }

    /**
     * Normalize an attachment reference object
     */
    function normalizeAttachment(a) {
        if (!a || typeof a !== 'object') return null;
        return {
            id: a.id || (a._id ? a._id.toString() : ''),
            type: a.type,
            itemId: a.itemId,
            name: a.name || 'Untitled',
            mimeType: a.mimeType || ''
        };
    }

    /**
     * Normalize a message object
     */
    function normalizeMessage(m) {
        if (!m) return null;
        return {
            id: m.id || (m._id ? m._id.toString() : ''),
            role: m.role,
            content: m.content || '',
            timestamp: m.timestamp || new Date().toISOString(),
            isSimulated: Boolean(m.isSimulated)
        };
    }

    /**
     * Legacy helper preserved for backward compatibility.
     * Does NOT touch localStorage for chat persistence.
     */
    function getChatStorageKey() {
        return 'studyos_chats_backend';
    }

    /**
     * Retrieve all conversation summaries for a specific folder.
     * The server excludes message bodies for performance; messageCount is provided.
     * 
     * @param {string} folderId
     * @returns {Promise<Array<Object>>}
     */
    async function getConversationsByFolder(folderId) {
        if (!folderId) return [];

        const response = await fetch(`/api/folders/${encodeURIComponent(folderId)}/conversations`, {
            method: 'GET',
            headers: { 'Accept': 'application/json' },
            credentials: 'same-origin'
        });

        if (response.status === 401) {
            throw new Error('Authentication required. Please log in.');
        }

        if (response.status === 404) {
            return [];
        }

        if (!response.ok) {
            const errorMsg = await extractErrorMessage(response, 'Failed to retrieve conversations.');
            throw new Error(errorMsg);
        }

        const data = await response.json();
        const rawList = data.conversations || [];
        const normalizedList = rawList.map(normalizeConversation);

        // Update in-memory cache with new metadata while preserving already loaded message bodies
        normalizedList.forEach(conv => {
            if (conversationCache.has(conv.id)) {
                const cached = conversationCache.get(conv.id);
                cached.title = conv.title;
                cached.titleManuallySet = conv.titleManuallySet;
                cached.messageCount = conv.messageCount;
                cached.attachments = conv.attachments;
                cached.updatedAt = conv.updatedAt;
            } else {
                conversationCache.set(conv.id, conv);
            }
        });

        return normalizedList;
    }

    /**
     * Retrieve a specific conversation by ID, including its full embedded message history.
     * Uses in-memory cache if full message history is already loaded.
     * 
     * @param {string} conversationId
     * @param {Object} [options]
     * @param {boolean} [options.force=false] - Force fresh fetch from backend
     * @returns {Promise<Object|null>}
     */
    async function getConversationById(conversationId, options = {}) {
        if (!conversationId) return null;

        const force = Boolean(options.force);
        if (!force && conversationCache.has(conversationId)) {
            const cached = conversationCache.get(conversationId);
            // If full message array is populated, return cached version
            if (Array.isArray(cached.messages) && cached.messages.length >= cached.messageCount) {
                return cached;
            }
        }

        const response = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}`, {
            method: 'GET',
            headers: { 'Accept': 'application/json' },
            credentials: 'same-origin'
        });

        if (response.status === 401) {
            throw new Error('Authentication required. Please log in.');
        }

        if (response.status === 404) {
            conversationCache.delete(conversationId);
            return null;
        }

        if (!response.ok) {
            const errorMsg = await extractErrorMessage(response, 'Failed to retrieve conversation.');
            throw new Error(errorMsg);
        }

        const raw = await response.json();
        const normalized = normalizeConversation(raw);
        conversationCache.set(conversationId, normalized);
        return normalized;
    }

    /**
     * Create a new conversation in a folder.
     * Default title is "New Chat" with titleManuallySet: false.
     * 
     * @param {string} folderId
     * @param {string} [title] - Optional initial title
     * @returns {Promise<Object>}
     */
    async function createConversation(folderId, title) {
        if (!folderId) {
            throw new Error('A valid folder ID is required to create a conversation.');
        }

        const payload = {};
        if (typeof title === 'string' && title.trim().length > 0) {
            payload.title = title.trim();
        }

        const response = await fetch(`/api/folders/${encodeURIComponent(folderId)}/conversations`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            credentials: 'same-origin',
            body: JSON.stringify(payload)
        });

        if (response.status === 401) {
            throw new Error('Authentication required. Please log in.');
        }

        if (!response.ok) {
            const errorMsg = await extractErrorMessage(response, 'Failed to create conversation.');
            throw new Error(errorMsg);
        }

        const raw = await response.json();
        const created = normalizeConversation(raw);
        conversationCache.set(created.id, created);
        return created;
    }

    /**
     * Add a message to an existing conversation.
     * Supports role 'user' or 'assistant'.
     * Auto-titling occurs on the first user message on the backend.
     * 
     * @param {string} conversationId
     * @param {'user'|'assistant'} role
     * @param {string} content
     * @param {boolean} [isSimulated=false]
     * @returns {Promise<Object>} Object containing message details, conversationTitle, and updated conversation
     */
    async function addMessage(conversationId, role, content, isSimulated = false) {
        if (!conversationId) throw new Error('Conversation ID required.');
        if (!content || !content.trim()) throw new Error('Message content cannot be empty.');
        if (role !== 'user' && role !== 'assistant') {
            throw new Error("Message role must be 'user' or 'assistant'.");
        }

        const payload = {
            role,
            content: content.trim(),
            isSimulated: Boolean(isSimulated)
        };

        const response = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            credentials: 'same-origin',
            body: JSON.stringify(payload)
        });

        if (response.status === 401) {
            throw new Error('Authentication required. Please log in.');
        }

        if (!response.ok) {
            const errorMsg = await extractErrorMessage(response, 'Failed to save message.');
            throw new Error(errorMsg);
        }

        const data = await response.json();
        const savedMessage = normalizeMessage(data.message);
        const updatedConversation = data.conversation ? normalizeConversation(data.conversation) : null;
        const conversationTitle = data.conversationTitle || (updatedConversation ? updatedConversation.title : 'New Chat');

        // Update in-memory cache
        if (conversationCache.has(conversationId)) {
            const cached = conversationCache.get(conversationId);
            if (!cached.messages.some(m => m.id === savedMessage.id)) {
                cached.messages.push(savedMessage);
            }
            cached.title = conversationTitle;
            cached.messageCount = (cached.messageCount || 0) + 1;
            cached.updatedAt = savedMessage.timestamp;
        } else if (updatedConversation) {
            conversationCache.set(conversationId, updatedConversation);
        }

        return {
            ...savedMessage,
            conversationTitle,
            conversation: updatedConversation
        };
    }

    /**
     * Rename an existing conversation.
     * Flags titleManuallySet: true on the backend to prevent auto-overwrites.
     * 
     * @param {string} conversationId
     * @param {string} title
     * @returns {Promise<Object>} The updated conversation
     */
    async function renameConversation(conversationId, title) {
        if (!conversationId) throw new Error('Conversation ID required.');
        if (!title || !title.trim()) throw new Error('Title cannot be empty.');

        const trimmed = title.trim();
        if (trimmed.length > 120) throw new Error('Title cannot exceed 120 characters.');

        const response = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            credentials: 'same-origin',
            body: JSON.stringify({ title: trimmed })
        });

        if (response.status === 401) {
            throw new Error('Authentication required. Please log in.');
        }

        if (!response.ok) {
            const errorMsg = await extractErrorMessage(response, 'Failed to rename conversation.');
            throw new Error(errorMsg);
        }

        const raw = await response.json();
        const updated = normalizeConversation(raw);

        // Update cache
        if (conversationCache.has(conversationId)) {
            const cached = conversationCache.get(conversationId);
            cached.title = updated.title;
            cached.titleManuallySet = true;
            cached.updatedAt = updated.updatedAt;
        } else {
            conversationCache.set(conversationId, updated);
        }

        return updated;
    }

    /**
     * Update context attachments for an existing conversation.
     * Persists lightweight references: type ('note'|'resource'), itemId, name, mimeType.
     * 
     * @param {string} conversationId
     * @param {Array<Object>} attachments
     * @returns {Promise<Object>} The updated conversation
     */
    async function updateAttachments(conversationId, attachments) {
        if (!conversationId) throw new Error('Conversation ID required.');
        if (!Array.isArray(attachments)) throw new Error('Attachments must be an array.');

        const response = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}/attachments`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            credentials: 'same-origin',
            body: JSON.stringify({ attachments })
        });

        if (response.status === 401) {
            throw new Error('Authentication required. Please log in.');
        }

        if (!response.ok) {
            const errorMsg = await extractErrorMessage(response, 'Failed to update attachments.');
            throw new Error(errorMsg);
        }

        const raw = await response.json();
        const updated = normalizeConversation(raw);

        if (conversationCache.has(conversationId)) {
            const cached = conversationCache.get(conversationId);
            cached.attachments = updated.attachments;
            cached.updatedAt = updated.updatedAt;
        } else {
            conversationCache.set(conversationId, updated);
        }

        return updated;
    }

    /**
     * Delete a conversation by ID from MongoDB.
     * 
     * @param {string} conversationId
     * @returns {Promise<boolean>}
     */
    async function deleteConversation(conversationId) {
        if (!conversationId) return false;

        const response = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}`, {
            method: 'DELETE',
            headers: { 'Accept': 'application/json' },
            credentials: 'same-origin'
        });

        if (response.status === 401) {
            throw new Error('Authentication required. Please log in.');
        }

        if (response.status === 404) {
            conversationCache.delete(conversationId);
            return false;
        }

        if (!response.ok) {
            const errorMsg = await extractErrorMessage(response, 'Failed to delete conversation.');
            throw new Error(errorMsg);
        }

        conversationCache.delete(conversationId);
        return true;
    }

    /**
     * Clear all conversations in a folder.
     * 
     * @param {string} folderId
     * @returns {Promise<boolean>}
     */
    async function clearFolderConversations(folderId) {
        if (!folderId) return false;
        try {
            const convs = await getConversationsByFolder(folderId);
            await Promise.all(convs.map(c => deleteConversation(c.id)));
            return true;
        } catch (e) {
            console.error('StudyOS: Error clearing folder conversations:', e);
            return false;
        }
    }

    /**
     * Generate a simulated mock educational response.
     * Explicitly marked as simulated; does not call external AI APIs.
     * When contextPayload is provided, references attached notes and resources.
     * 
     * @param {string} query
     * @param {string} [folderName='this subject']
     * @param {Object|null} [contextPayload=null]
     * @returns {Promise<string>}
     */
    async function generateMockResponse(query, folderName = 'this subject', contextPayload = null) {
        const lower = (query || '').toLowerCase();

        // Simulate slight network delay for realism (350ms)
        await new Promise(r => setTimeout(r, 350));

        const hasContext = contextPayload && Array.isArray(contextPayload.items) && contextPayload.items.length > 0;
        let contextHeader = '';
        let extractedExcerpts = '';

        if (hasContext) {
            const namesList = contextPayload.items.map(item => `**${item.name}** (${item.type === 'note' ? 'Note' : 'Resource'})`).join(', ');
            contextHeader = `📎 *Using selected context from ${namesList}:*\n\n`;

            const textItems = contextPayload.items.filter(item => item.content && item.content.trim().length > 0);
            const binaryItems = contextPayload.items.filter(item => item.content === null);

            if (textItems.length > 0) {
                // Extract a concise preview snippet from the first text item
                const firstSnippet = textItems[0].content.trim().replace(/\s+/g, ' ').slice(0, 180);
                extractedExcerpts = `> "${firstSnippet}${textItems[0].content.length > 180 ? '...' : ''}"\n\n`;
            }

            if (binaryItems.length > 0) {
                const binaryNames = binaryItems.map(b => b.name).join(', ');
                extractedExcerpts += `*(Note: Direct text extraction is not supported for binary file(s): ${binaryNames}. Metadata included as context reference.)*\n\n`;
            }
        }

        if (lower.includes('quiz') || lower.includes('practice') || lower.includes('question')) {
            return `${contextHeader}` +
                `Here is a practice recall question on **${folderName}**${hasContext ? ' based on your selected materials' : ''}:\n\n` +
                `${extractedExcerpts}` +
                `**Question:** Which core principle is most fundamental when structuring solutions in ${folderName}?\n` +
                `• A) Maximizing complexity before testing\n` +
                `• B) Clear separation of concerns and step-by-step verification\n` +
                `• C) Relying on unverified assumptions\n\n` +
                `*Correct Answer: B. Breaking problems into modular components ensures maintainability and predictable outcomes.*`;
        }

        if (lower.includes('flashcard') || lower.includes('term') || lower.includes('concept')) {
            return `${contextHeader}` +
                `Here are key study concepts for **${folderName}**${hasContext ? ' highlighted in your context' : ''}:\n\n` +
                `${extractedExcerpts}` +
                `1. **Core Abstraction:** Encapsulating fundamental principles into reusable components.\n` +
                `2. **State Management:** Tracking predictable data flow across workspace actions.\n` +
                `3. **Verification Loop:** Validating assumptions continuously with automated tests.`;
        }

        if (lower.includes('summar') || lower.includes('overview') || lower.includes('explain')) {
            return `${contextHeader}` +
                `Here is a structured overview of **${folderName}** regarding "${query}"${hasContext ? ' referencing your attached context' : ''}:\n\n` +
                `${extractedExcerpts}` +
                `• **Key Idea:** Focus on structured fundamentals, active recall, and clean organization.\n` +
                `• **Practical Application:** Connect lecture materials directly with your folder notes and resources.\n` +
                `• **Recommended Next Step:** Create a dedicated note in the Notes workspace to capture your personalized synthesis.`;
        }

        return `${contextHeader}` +
            `Here is a study breakdown for your query on **${folderName}**:\n\n` +
            `${extractedExcerpts}` +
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
        renameConversation,
        updateAttachments,
        deleteConversation,
        clearFolderConversations,
        generateMockResponse,
        getChatStorageKey
    };

})(typeof window !== 'undefined' ? window : this);
