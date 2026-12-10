/**
 * StudyOS - Folder AI Chat Data Service (Backend API Integration)
 * 
 * Provides asynchronous persistence for workspace chat conversations and messages
 * backed by MongoDB Atlas. All operations are authenticated via session cookies
 * and scoped strictly to the authenticated user and folder on the server.
 * 
 * Endpoints:
 * - GET    /api/folders/:folderId/conversations
 * - POST   /api/folders/:folderId/conversations
 * - GET    /api/conversations/:id
 * - POST   /api/conversations/:id/messages
 * - POST   /api/conversations/:id/respond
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
            isSimulated: Boolean(m.isSimulated),
            citations: Array.isArray(m.citations) ? m.citations : [],
            notices: Array.isArray(m.notices) ? m.notices : [],
            isIncomplete: Boolean(m.isIncomplete),
            model: m.model || undefined,
            usage: m.usage || undefined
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
     * Send a prompt to the real Gemini AI chat endpoint with SSE streaming
     * and automatic JSON / HTTP-error fallback.
     *
     * @param {string} conversationId
     * @param {string} message
     * @param {Object} [callbacks]
     * @returns {Promise<void>}
     */
    async function respond(conversationId, message, callbacks = {}) {
        const {
            onStatus,
            onMeta,
            onDelta,
            onDone,
            onError,
            signal
        } = callbacks;

        const notifyError = (errPayload) => {
            if (typeof onError === 'function') {
                onError(errPayload);
            }
        };

        const applyDonePayload = (payload) => {
            const userMessage = payload?.userMessage ? normalizeMessage(payload.userMessage) : null;
            const assistantMessage = payload?.message ? normalizeMessage(payload.message) : null;

            const cached = conversationCache.get(conversationId);
            if (cached) {
                if (userMessage && !cached.messages.some(m => m.id === userMessage.id)) {
                    cached.messages.push(userMessage);
                }
                if (assistantMessage && !cached.messages.some(m => m.id === assistantMessage.id)) {
                    cached.messages.push(assistantMessage);
                }
                if (payload?.conversation) {
                    if (payload.conversation.title) cached.title = payload.conversation.title;
                    if (typeof payload.conversation.messageCount === 'number') {
                        cached.messageCount = payload.conversation.messageCount;
                    }
                }
                if (assistantMessage) {
                    cached.updatedAt = assistantMessage.timestamp;
                }
            }

            if (typeof onDone === 'function') {
                onDone({
                    ...payload,
                    userMessage,
                    message: assistantMessage
                });
            }
        };

        let response;
        try {
            response = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}/respond`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'text/event-stream, application/json'
                },
                credentials: 'same-origin',
                signal,
                body: JSON.stringify({ message, stream: true })
            });
        } catch (err) {
            if (err && err.name === 'AbortError') return;
            notifyError({
                code: 'NETWORK_ERROR',
                message: 'Could not reach the StudyOS server. Check your connection and try again.'
            });
            return;
        }

        const contentType = (response.headers.get('content-type') || '').toLowerCase();

        // Fallback when the server responds with JSON (either non-streaming success or HTTP error)
        if (contentType.includes('application/json') || !response.body) {
            let payload = {};
            try {
                payload = await response.json();
            } catch (_e) {
                payload = {};
            }

            if (!response.ok) {
                notifyError({
                    status: response.status,
                    code: payload.code || 'HTTP_ERROR',
                    message: payload.message || `Request failed with status ${response.status}.`,
                    retryAfterSeconds: payload.retryAfterSeconds
                });
                return;
            }

            applyDonePayload(payload);
            return;
        }

        if (!response.ok) {
            notifyError({
                status: response.status,
                code: 'HTTP_ERROR',
                message: `Request failed with status ${response.status}.`
            });
            return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        let sawDone = false;
        let sawError = false;
        let donePayload = null;

        function dispatchFrame(rawFrame) {
            const lines = rawFrame.split('\n');
            let eventName = 'message';
            const dataLines = [];

            for (const line of lines) {
                if (!line || line.startsWith(':')) continue;
                if (line.startsWith('event:')) {
                    eventName = line.slice(6).trim();
                } else if (line.startsWith('data:')) {
                    dataLines.push(line.slice(5).trimStart());
                }
            }

            if (dataLines.length === 0) return;

            let parsed;
            try {
                parsed = JSON.parse(dataLines.join('\n'));
            } catch (_err) {
                return;
            }

            if (eventName === 'status' && typeof onStatus === 'function') {
                onStatus(parsed);
            } else if (eventName === 'meta' && typeof onMeta === 'function') {
                onMeta(parsed);
            } else if (eventName === 'delta' && typeof onDelta === 'function') {
                onDelta(parsed);
            } else if (eventName === 'done') {
                sawDone = true;
                donePayload = parsed;
            } else if (eventName === 'error') {
                sawError = true;
                notifyError(parsed);
            }
        }

        try {
            while (true) {
                const { value, done } = await reader.read();
                if (done) break;

                buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, '\n');

                let separatorIndex;
                while ((separatorIndex = buffer.indexOf('\n\n')) !== -1) {
                    const frame = buffer.slice(0, separatorIndex);
                    buffer = buffer.slice(separatorIndex + 2);
                    if (frame.trim()) {
                        dispatchFrame(frame);
                    }
                }
            }

            buffer = (buffer + decoder.decode()).replace(/\r\n/g, '\n');
            if (buffer.trim()) {
                dispatchFrame(buffer);
            }
        } catch (err) {
            if (err && err.name === 'AbortError') return;
            if (signal && signal.aborted) return;
            if (!sawDone && !sawError) {
                notifyError({
                    code: 'STREAM_ERROR',
                    message: 'Connection interrupted while streaming the response.'
                });
                return;
            }
        }

        if (sawDone && donePayload !== null) {
            applyDonePayload(donePayload);
            return;
        }

        if (!sawDone && !sawError && !(signal && signal.aborted)) {
            notifyError({
                code: 'STREAM_ENDED',
                message: 'The response stream ended unexpectedly. Please try again.'
            });
        }
    }

    // Expose public API
    window.ChatService = {
        getConversationsByFolder,
        getConversationById,
        createConversation,
        addMessage,
        respond,
        renameConversation,
        updateAttachments,
        deleteConversation,
        clearFolderConversations,
        getChatStorageKey
    };

})(typeof window !== 'undefined' ? window : this);
