/**
 * StudyOS - Folder AI Chat Controller (MongoDB-Backed Workspace)
 * 
 * Manages the AI chat experience scoped to a specific folder:
 * - Persistent storage via ChatService & MongoDB Atlas
 * - Conversation management (list, switch, create, rename, delete)
 * - Message rendering with simulated AI indicators
 * - Quick prompt chips and automated educational replies
 * - Auto-titling on first prompt and manual rename protections
 */

document.addEventListener('DOMContentLoaded', async () => {
    'use strict';

    // ----------------------------------------------------
    // 1. STATE & DOM REFERENCES
    // ----------------------------------------------------
    const urlParams = new URLSearchParams(window.location.search);
    const folderId = urlParams.get('id');

    // DOM Elements
    const conversationsList = document.getElementById('conversations-list');
    const newChatBtn = document.getElementById('new-chat-btn');
    const deleteChatBtn = document.getElementById('delete-chat-btn');
    const renameChatBtn = document.getElementById('rename-chat-btn');
    const chatStream = document.getElementById('chat-stream');
    const chatForm = document.getElementById('chat-form');
    const chatInput = document.getElementById('chat-input');
    const chatSendBtn = document.getElementById('chat-send-btn');
    const activeChatTitle = document.getElementById('active-chat-title');
    const jumpToNotes = document.getElementById('jump-to-notes');
    const jumpToResources = document.getElementById('jump-to-resources');

    // Delete Modal Elements
    const deleteModal = document.getElementById('delete-chat-modal');
    const deleteCancel = document.getElementById('delete-chat-cancel');
    const deleteConfirm = document.getElementById('delete-chat-confirm');

    // State
    let currentFolder = null;
    let conversations = [];
    let activeConversation = null;
    let isResponding = false;
    let conversationPendingDeleteId = null;
    let activeSelectionRequestId = 0;

    // ----------------------------------------------------
    // 2. HELPER UTILITIES
    // ----------------------------------------------------
    function escapeHTML(str) {
        if (!str || typeof str !== 'string') return '';
        return str.replace(/[&<>'"]/g, tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag));
    }

    function timeAgo(dateInput) {
        if (!dateInput) return 'just now';
        const date = new Date(dateInput);
        const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
        if (seconds < 60) return 'just now';
        const minutes = Math.floor(seconds / 60);
        if (minutes < 60) return `${minutes}m ago`;
        const hours = Math.floor(minutes / 60);
        if (hours < 24) return `${hours}h ago`;
        const days = Math.floor(days / 24);
        if (days < 30) return `${days}d ago`;
        return date.toLocaleDateString();
    }

    function renderMathIfAvailable(el) {
        if (window.renderMathInElement && el) {
            try {
                window.renderMathInElement(el, {
                    delimiters: [
                        { left: '$$', right: '$$', display: true },
                        { left: '\\(', right: '\\)', display: false }
                    ]
                });
            } catch (e) {
                // Ignore KaTeX formatting errors
            }
        }
    }

    function setInputDisabled(disabled) {
        if (chatInput) chatInput.disabled = disabled;
        if (chatSendBtn) {
            chatSendBtn.disabled = disabled;
            if (disabled) {
                chatSendBtn.classList.add('opacity-50', 'cursor-not-allowed');
            } else {
                chatSendBtn.classList.remove('opacity-50', 'cursor-not-allowed');
            }
        }
    }

    // ----------------------------------------------------
    // 3. INITIALIZATION
    // ----------------------------------------------------
    async function init() {
        if (!folderId) {
            if (window.StudyOSUI) {
                window.StudyOSUI.toast('No folder specified. Redirecting to Library...', 'error');
            }
            setTimeout(() => { window.location.href = 'library.html'; }, 1500);
            return;
        }

        // Load folder metadata for context
        try {
            if (window.currentWorkspaceFolder) {
                currentFolder = window.currentWorkspaceFolder;
            } else {
                const res = await fetch(`/api/folders/${encodeURIComponent(folderId)}`, {
                    headers: { 'Accept': 'application/json' },
                    credentials: 'same-origin'
                });
                if (res.ok) {
                    const data = await res.json();
                    currentFolder = data.folder || data;
                } else if (res.status === 404) {
                    if (window.StudyOSUI) {
                        window.StudyOSUI.toast('Folder not found. Redirecting to Library...', 'error');
                    }
                    setTimeout(() => { window.location.href = 'library.html'; }, 1500);
                    return;
                }
            }
        } catch (e) {
            console.error('StudyOS: Error reading folder metadata', e);
        }

        // Setup jump links
        if (jumpToNotes) jumpToNotes.href = `folder-notes.html?id=${encodeURIComponent(folderId)}`;
        if (jumpToResources) jumpToResources.href = `folder-resources.html?id=${encodeURIComponent(folderId)}`;

        await loadConversations();
    }

    async function loadConversations() {
        if (!window.ChatService) return;

        try {
            conversations = await window.ChatService.getConversationsByFolder(folderId);

            if (conversations.length === 0) {
                // Initialize default conversation titled "New Chat"
                const initialConv = await window.ChatService.createConversation(folderId);
                conversations = [initialConv];
                await selectConversation(initialConv.id);
            } else {
                // Keep active or select first
                const targetId = (activeConversation && conversations.some(c => c.id === activeConversation.id))
                    ? activeConversation.id
                    : conversations[0].id;
                await selectConversation(targetId);
            }
        } catch (err) {
            console.error('StudyOS: Failed to load conversations', err);
            if (window.StudyOSUI) {
                window.StudyOSUI.toast(err.message || 'Failed to load conversations from server', 'error');
            }
            renderEmptyState();
        }
    }

    /**
     * Select a conversation by ID and load its complete message history.
     */
    async function selectConversation(convId) {
        if (!convId || !window.ChatService) return;
        const reqId = ++activeSelectionRequestId;

        // Check if full conversation with messages is in memory
        let conv = conversations.find(c => c.id === convId);

        activeConversation = conv || { id: convId, title: 'Chat', messages: [] };
        renderActiveConversationHeader();
        renderConversationsList();

        // If messages already present, render them immediately
        if (conv && Array.isArray(conv.messages) && conv.messages.length > 0) {
            renderActiveConversation();
            return;
        }

        // Otherwise fetch full conversation from server
        try {
            const fullConv = await window.ChatService.getConversationById(convId);
            if (reqId !== activeSelectionRequestId) return; // Stale request guard

            if (fullConv) {
                activeConversation = fullConv;
                const idx = conversations.findIndex(c => c.id === convId);
                if (idx !== -1) {
                    conversations[idx] = fullConv;
                }
                renderActiveConversationHeader();
                renderConversationsList();
                renderActiveConversation();
            }
        } catch (err) {
            if (reqId === activeSelectionRequestId) {
                console.error('StudyOS: Error loading full conversation', err);
                if (window.StudyOSUI) {
                    window.StudyOSUI.toast('Failed to load conversation history', 'error');
                }
            }
        }
    }

    // ----------------------------------------------------
    // 4. RENDERING CONVERSATIONS LIST
    // ----------------------------------------------------
    function renderConversationsList() {
        if (!conversationsList) return;
        conversationsList.innerHTML = '';

        conversations.forEach(conv => {
            const isActive = activeConversation && activeConversation.id === conv.id;
            const item = document.createElement('div');
            item.className = `p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between group ${
                isActive
                    ? 'bg-primary-container/20 border-primary-container/50 shadow-sm'
                    : 'bg-surface-container-low/40 border-outline-variant/20 hover:border-outline-variant/50 hover:bg-surface-variant/30'
            }`;
            item.dataset.conversationId = conv.id;

            const msgCount = typeof conv.messageCount === 'number'
                ? conv.messageCount
                : (Array.isArray(conv.messages) ? conv.messages.length : 0);

            item.innerHTML = `
                <div class="min-w-0 flex-1 pr-2">
                    <div class="flex items-center gap-1.5 mb-1">
                        <span class="material-symbols-outlined text-[15px] ${isActive ? 'text-primary' : 'text-on-surface-variant'}">chat</span>
                        <h4 class="font-headline-md text-xs font-semibold text-on-surface truncate group-hover:text-primary transition-colors">
                            ${escapeHTML(conv.title || 'New Chat')}
                        </h4>
                    </div>
                    <div class="flex items-center gap-2 text-[10px] font-code-sm text-on-surface-variant/60">
                        <span>${timeAgo(conv.updatedAt)}</span>
                        <span>•</span>
                        <span>${msgCount} message${msgCount !== 1 ? 's' : ''}</span>
                    </div>
                </div>
                <div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button type="button" class="btn-rename-conv p-1 text-on-surface-variant/50 hover:text-primary hover:bg-primary-container/20 rounded-md transition-colors" title="Rename conversation">
                        <span class="material-symbols-outlined text-[15px]">edit</span>
                    </button>
                    <button type="button" class="btn-del-conv p-1 text-on-surface-variant/50 hover:text-error hover:bg-error-container/20 rounded-md transition-colors" title="Delete conversation">
                        <span class="material-symbols-outlined text-[15px]">close</span>
                    </button>
                </div>
            `;

            // Click on conversation item to switch
            item.addEventListener('click', (e) => {
                if (e.target.closest('.btn-del-conv') || e.target.closest('.btn-rename-conv')) return;
                selectConversation(conv.id);
            });

            // Rename button in item
            const renameBtn = item.querySelector('.btn-rename-conv');
            if (renameBtn) {
                renameBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    promptRenameConversation(conv.id);
                });
            }

            // Delete button in item
            const delBtn = item.querySelector('.btn-del-conv');
            if (delBtn) {
                delBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    promptDeleteConversation(conv.id);
                });
            }

            conversationsList.appendChild(item);
        });
    }

    // ----------------------------------------------------
    // 5. RENDERING MESSAGES STREAM & HEADER
    // ----------------------------------------------------
    function renderActiveConversationHeader() {
        if (!activeChatTitle || !activeConversation) return;
        activeChatTitle.innerHTML = `
            <span class="w-1.5 h-1.5 rounded-full bg-primary-container animate-pulse"></span>
            <span class="truncate max-w-[280px]">${escapeHTML(activeConversation.title || 'New Chat')}</span>
        `;
    }

    function renderActiveConversation() {
        if (!chatStream || !activeConversation) return;

        renderActiveConversationHeader();
        chatStream.innerHTML = '';

        const messages = activeConversation.messages || [];

        if (messages.length === 0) {
            renderEmptyState();
            return;
        }

        messages.forEach(msg => {
            appendMessageToStream(msg, false);
        });

        chatStream.scrollTop = chatStream.scrollHeight;
    }

    function renderEmptyState() {
        const folderName = currentFolder ? currentFolder.name : 'this workspace';
        const emptyDiv = document.createElement('div');
        emptyDiv.className = 'flex flex-col items-center justify-center my-auto py-12 text-center max-w-md mx-auto';
        emptyDiv.innerHTML = `
            <div class="w-14 h-14 rounded-2xl bg-primary-container/20 border border-primary-container/40 flex items-center justify-center text-primary mb-4 shadow-sm">
                <span class="material-symbols-outlined text-[30px]">smart_toy</span>
            </div>
            <h3 class="font-headline-md text-base font-bold text-on-surface mb-1">
                StudyOS AI Tutor — ${escapeHTML(folderName)}
            </h3>
            <p class="text-xs text-on-surface-variant leading-relaxed mb-6">
                Ask questions, review key concepts, generate practice quizzes, or summarize your notes for this folder.
            </p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full text-left">
                <button type="button" class="empty-prompt-card p-3 rounded-xl bg-surface-container-low/70 hover:bg-surface-container-high border border-outline-variant/30 hover:border-primary/50 text-xs transition-all text-on-surface cursor-pointer"
                    data-prompt="Summarize the core takeaways for this folder.">
                    <span class="text-primary font-semibold block mb-0.5">⚡ Summarize Notes</span>
                    <span class="text-[11px] text-on-surface-variant">Get a concise study outline</span>
                </button>
                <button type="button" class="empty-prompt-card p-3 rounded-xl bg-surface-container-low/70 hover:bg-surface-container-high border border-outline-variant/30 hover:border-primary/50 text-xs transition-all text-on-surface cursor-pointer"
                    data-prompt="Generate a 3-question practice quiz on this folder.">
                    <span class="text-primary font-semibold block mb-0.5">❓ Practice Quiz</span>
                    <span class="text-[11px] text-on-surface-variant">Test your knowledge</span>
                </button>
            </div>
        `;

        emptyDiv.querySelectorAll('.empty-prompt-card').forEach(btn => {
            btn.addEventListener('click', () => {
                const prompt = btn.getAttribute('data-prompt');
                if (prompt) submitMessage(prompt);
            });
        });

        chatStream.appendChild(emptyDiv);
    }

    function appendMessageToStream(msg, shouldScroll = true) {
        const isUser = msg.role === 'user';
        const msgDiv = document.createElement('div');
        msgDiv.className = `flex gap-3 max-w-[92%] md:max-w-[85%] ${isUser ? 'self-end flex-row-reverse' : 'self-start'}`;

        if (isUser) {
            msgDiv.innerHTML = `
                <div class="w-7 h-7 rounded-full bg-surface-variant flex-shrink-0 flex items-center justify-center border border-outline-variant mt-0.5 text-on-surface shadow-sm">
                    <span class="material-symbols-outlined text-[15px]">person</span>
                </div>
                <div class="bg-primary-container/20 border border-primary-container/35 rounded-2xl rounded-tr-sm p-3.5 text-xs md:text-sm text-on-background leading-relaxed shadow-sm">
                    <p class="whitespace-pre-wrap">${escapeHTML(msg.content)}</p>
                    <span class="text-[10px] font-code-sm text-on-surface-variant/60 block text-right mt-1.5">${timeAgo(msg.timestamp)}</span>
                </div>
            `;
        } else {
            msgDiv.innerHTML = `
                <div class="w-7 h-7 rounded-full bg-primary-container/20 flex-shrink-0 flex items-center justify-center border border-primary-container/50 mt-0.5 text-primary shadow-sm">
                    <span class="material-symbols-outlined text-[15px]">smart_toy</span>
                </div>
                <div class="bg-surface-variant/40 border border-outline-variant/30 rounded-2xl rounded-tl-sm p-3.5 text-xs md:text-sm text-on-surface leading-relaxed shadow-sm w-full">
                    <div class="flex items-center gap-2 mb-2">
                        <span class="text-xs font-semibold text-primary">StudyOS Assistant</span>
                        <span class="text-[9px] font-mono px-1.5 py-0.2 rounded bg-primary-container/20 text-primary border border-primary-container/30 uppercase">
                            Simulated AI
                        </span>
                    </div>
                    <div class="chat-content leading-relaxed whitespace-pre-wrap">${escapeHTML(msg.content)}</div>
                    <span class="text-[10px] font-code-sm text-on-surface-variant/60 block mt-2">${timeAgo(msg.timestamp)}</span>
                </div>
            `;
        }

        chatStream.appendChild(msgDiv);
        renderMathIfAvailable(msgDiv);

        if (shouldScroll) {
            chatStream.scrollTop = chatStream.scrollHeight;
        }
    }

    let typingIndicatorElement = null;
    function showTypingIndicator() {
        if (typingIndicatorElement) return;
        typingIndicatorElement = document.createElement('div');
        typingIndicatorElement.className = 'flex gap-3 max-w-[85%] self-start animate-in fade-in duration-150';
        typingIndicatorElement.innerHTML = `
            <div class="w-7 h-7 rounded-full bg-primary-container/20 flex-shrink-0 flex items-center justify-center border border-primary-container/50 mt-0.5 text-primary shadow-sm">
                <span class="material-symbols-outlined text-[15px]">smart_toy</span>
            </div>
            <div class="bg-surface-variant/40 border border-outline-variant/30 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5 text-on-surface-variant">
                <span class="w-1.5 h-1.5 rounded-full bg-primary animate-bounce"></span>
                <span class="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:0.2s]"></span>
                <span class="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:0.4s]"></span>
                <span class="text-[11px] font-code-sm text-on-surface-variant/70 ml-2">Thinking...</span>
            </div>
        `;
        chatStream.appendChild(typingIndicatorElement);
        chatStream.scrollTop = chatStream.scrollHeight;
    }

    function removeTypingIndicator() {
        if (typingIndicatorElement) {
            typingIndicatorElement.remove();
            typingIndicatorElement = null;
        }
    }

    // ----------------------------------------------------
    // 6. MESSAGE SENDING WORKFLOW
    // ----------------------------------------------------
    async function submitMessage(text) {
        if (!text || !text.trim() || isResponding || !activeConversation) return;

        const cleanText = text.trim();
        const targetConvId = activeConversation.id;

        isResponding = true;
        setInputDisabled(true);

        if (chatInput) chatInput.value = '';

        try {
            // Remove empty state if currently displayed
            const emptyStateEl = chatStream.querySelector('.empty-prompt-card');
            if (emptyStateEl) chatStream.innerHTML = '';

            // 1. Save User Message to MongoDB
            const userMsgResult = await window.ChatService.addMessage(targetConvId, 'user', cleanText);

            // Update conversation title and messageCount in local list
            const convItem = conversations.find(c => c.id === targetConvId);
            if (convItem) {
                convItem.title = userMsgResult.conversationTitle;
                convItem.messageCount = (convItem.messageCount || 0) + 1;
                convItem.updatedAt = userMsgResult.timestamp;
            }

            // If user is still viewing the same conversation, render user message
            if (activeConversation && activeConversation.id === targetConvId) {
                activeConversation.title = userMsgResult.conversationTitle;
                if (!Array.isArray(activeConversation.messages)) {
                    activeConversation.messages = [];
                }
                if (!activeConversation.messages.some(m => m.id === userMsgResult.id)) {
                    activeConversation.messages.push(userMsgResult);
                }
                appendMessageToStream(userMsgResult, true);
                renderActiveConversationHeader();
                renderConversationsList();
                showTypingIndicator();
            }

            // 2. Generate Simulated AI Reply
            const folderName = currentFolder ? currentFolder.name : 'this subject';
            const replyText = await window.ChatService.generateMockResponse(cleanText, folderName);

            // Remove typing indicator before rendering response
            if (activeConversation && activeConversation.id === targetConvId) {
                removeTypingIndicator();
            }

            // 3. Save Assistant Message to MongoDB
            let assistantMsgResult = null;
            try {
                assistantMsgResult = await window.ChatService.addMessage(targetConvId, 'assistant', replyText, true);
            } catch (saveErr) {
                console.error('StudyOS: Failed to save assistant response', saveErr);
                if (activeConversation && activeConversation.id === targetConvId) {
                    removeTypingIndicator();
                    const errBanner = document.createElement('div');
                    errBanner.className = 'text-center p-3 text-xs text-error bg-error-container/20 rounded-xl border border-error/40 my-2';
                    errBanner.innerHTML = `
                        <span>Failed to save simulated AI response to server.</span>
                        <button type="button" class="btn-retry-ai ml-2 underline hover:text-primary font-semibold">Retry</button>
                    `;
                    errBanner.querySelector('.btn-retry-ai').addEventListener('click', async () => {
                        errBanner.remove();
                        showTypingIndicator();
                        try {
                            const retried = await window.ChatService.addMessage(targetConvId, 'assistant', replyText, true);
                            removeTypingIndicator();
                            if (activeConversation && activeConversation.id === targetConvId) {
                                appendMessageToStream(retried, true);
                                renderConversationsList();
                            }
                        } catch (reErr) {
                            removeTypingIndicator();
                            if (window.StudyOSUI) {
                                window.StudyOSUI.toast('Retry failed: ' + reErr.message, 'error');
                            }
                        }
                    });
                    chatStream.appendChild(errBanner);
                }
                return;
            }

            // Update conversation in sidebar list
            if (convItem) {
                convItem.messageCount = (convItem.messageCount || 0) + 1;
                convItem.updatedAt = assistantMsgResult.timestamp;
            }

            // Render Assistant Message if still on same conversation
            if (activeConversation && activeConversation.id === targetConvId) {
                if (!activeConversation.messages.some(m => m.id === assistantMsgResult.id)) {
                    activeConversation.messages.push(assistantMsgResult);
                }
                appendMessageToStream(assistantMsgResult, true);
                renderConversationsList();
            }
        } catch (err) {
            console.error('StudyOS: Chat message workflow error', err);
            removeTypingIndicator();
            if (activeConversation && activeConversation.id === targetConvId) {
                const errorDiv = document.createElement('div');
                errorDiv.className = 'text-center p-3 text-xs text-error bg-error-container/20 rounded-xl border border-error/40 my-2';
                errorDiv.textContent = 'Error processing message: ' + (err.message || 'Please try again.');
                chatStream.appendChild(errorDiv);
            }
            if (window.StudyOSUI) {
                window.StudyOSUI.toast(err.message || 'Failed to send message', 'error');
            }
        } finally {
            isResponding = false;
            setInputDisabled(false);
            if (chatInput) chatInput.focus();
        }
    }

    // ----------------------------------------------------
    // 7. CONVERSATION ACTIONS (CREATE, RENAME, DELETE)
    // ----------------------------------------------------
    async function handleNewChat() {
        if (!folderId || !window.ChatService || isResponding) return;
        try {
            const newConv = await window.ChatService.createConversation(folderId);
            conversations.unshift(newConv);
            renderConversationsList();
            await selectConversation(newConv.id);
            if (chatInput) chatInput.focus();
        } catch (err) {
            console.error('StudyOS: Failed to create conversation', err);
            if (window.StudyOSUI) {
                window.StudyOSUI.toast(err.message || 'Failed to create conversation', 'error');
            }
        }
    }

    async function promptRenameConversation(convId) {
        if (!convId || !window.ChatService) return;
        const conv = conversations.find(c => c.id === convId) || (activeConversation && activeConversation.id === convId ? activeConversation : null);
        if (!conv) return;

        if (!window.StudyOSUI || typeof window.StudyOSUI.prompt !== 'function') {
            console.error('StudyOSUI.prompt not available');
            return;
        }

        const newTitle = await window.StudyOSUI.prompt({
            title: 'Rename Conversation',
            message: 'Enter a new title for this conversation:',
            label: 'Conversation Title',
            defaultValue: conv.title || '',
            placeholder: 'e.g., Biology Review Session',
            confirmText: 'Rename',
            cancelText: 'Cancel',
            icon: 'edit',
            validate: (val) => {
                const trimmed = val ? val.trim() : '';
                if (!trimmed) return 'Title cannot be empty.';
                if (trimmed.length > 120) return 'Title cannot exceed 120 characters.';
                return null;
            }
        });

        if (!newTitle || newTitle.trim() === conv.title) return;

        try {
            const updated = await window.ChatService.renameConversation(convId, newTitle.trim());
            conv.title = updated.title;
            conv.titleManuallySet = true;
            if (activeConversation && activeConversation.id === convId) {
                activeConversation.title = updated.title;
                activeConversation.titleManuallySet = true;
                renderActiveConversationHeader();
            }
            renderConversationsList();
            if (window.StudyOSUI) {
                window.StudyOSUI.toast('Conversation renamed successfully', 'success');
            }
        } catch (err) {
            console.error('StudyOS: Failed to rename conversation', err);
            if (window.StudyOSUI) {
                window.StudyOSUI.toast(err.message || 'Failed to rename conversation', 'error');
            }
        }
    }

    function promptDeleteConversation(convId) {
        conversationPendingDeleteId = convId;
        if (deleteModal) deleteModal.classList.remove('hidden');
    }

    function closeDeleteModal() {
        conversationPendingDeleteId = null;
        if (deleteModal) deleteModal.classList.add('hidden');
    }

    async function confirmDeleteConversation() {
        if (!conversationPendingDeleteId || !window.ChatService) return;
        const idToDelete = conversationPendingDeleteId;

        try {
            await window.ChatService.deleteConversation(idToDelete);
            closeDeleteModal();

            // Remove from local conversations list
            conversations = conversations.filter(c => c.id !== idToDelete);

            // If deleted conversation was active
            if (activeConversation && activeConversation.id === idToDelete) {
                if (conversations.length > 0) {
                    await selectConversation(conversations[0].id);
                } else {
                    // Create fresh default chat if no conversations remain
                    const freshConv = await window.ChatService.createConversation(folderId);
                    conversations = [freshConv];
                    await selectConversation(freshConv.id);
                }
            } else {
                renderConversationsList();
            }

            if (window.StudyOSUI) {
                window.StudyOSUI.toast('Conversation deleted', 'info');
            }
        } catch (err) {
            console.error('StudyOS: Failed to delete conversation', err);
            if (window.StudyOSUI) {
                window.StudyOSUI.toast(err.message || 'Failed to delete conversation', 'error');
            }
        }
    }

    // ----------------------------------------------------
    // 8. EVENT LISTENERS
    // ----------------------------------------------------
    if (chatForm) {
        chatForm.addEventListener('submit', (e) => {
            e.preventDefault();
            if (chatInput) {
                submitMessage(chatInput.value);
            }
        });
    }

    if (newChatBtn) {
        newChatBtn.addEventListener('click', handleNewChat);
    }

    if (renameChatBtn) {
        renameChatBtn.addEventListener('click', () => {
            if (activeConversation) {
                promptRenameConversation(activeConversation.id);
            }
        });
    }

    if (activeChatTitle) {
        activeChatTitle.classList.add('cursor-pointer', 'hover:opacity-80', 'transition-opacity');
        activeChatTitle.title = 'Click to rename conversation';
        activeChatTitle.addEventListener('click', () => {
            if (activeConversation) {
                promptRenameConversation(activeConversation.id);
            }
        });
    }

    if (deleteChatBtn) {
        deleteChatBtn.addEventListener('click', () => {
            if (activeConversation) {
                promptDeleteConversation(activeConversation.id);
            }
        });
    }

    // Quick prompt chips
    document.querySelectorAll('.quick-chip').forEach(chip => {
        chip.addEventListener('click', () => {
            const prompt = chip.getAttribute('data-prompt');
            if (prompt) submitMessage(prompt);
        });
    });

    // Delete Modal controls
    if (deleteCancel) deleteCancel.addEventListener('click', closeDeleteModal);
    if (deleteConfirm) deleteConfirm.addEventListener('click', confirmDeleteConversation);
    if (deleteModal) {
        deleteModal.addEventListener('click', (e) => {
            if (e.target === deleteModal) closeDeleteModal();
        });
    }

    // Launch initialization
    await init();
});
