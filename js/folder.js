/**
 * StudyOS - Folder AI Chat Controller (Simulated Educational Workspace)
 * 
 * Manages the AI chat experience scoped to a specific folder:
 * - Scoped persistence in localStorage via ChatService
 * - Conversation management (list, switch, create, delete)
 * - Message rendering with simulated AI indicators
 * - Quick prompt chips and automated replies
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
    const chatStream = document.getElementById('chat-stream');
    const chatForm = document.getElementById('chat-form');
    const chatInput = document.getElementById('chat-input');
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
        const days = Math.floor(hours / 24);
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

    // ----------------------------------------------------
    // 3. INITIALIZATION
    // ----------------------------------------------------
    async function init() {
        if (!folderId) return;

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

        conversations = await window.ChatService.getConversationsByFolder(folderId);

        if (conversations.length === 0) {
            const folderName = currentFolder ? currentFolder.name : 'Workspace';
            const initialConv = await window.ChatService.createConversation(folderId, `${folderName} Overview`);
            conversations = [initialConv];
            activeConversation = initialConv;
        } else {
            // Keep active or select first
            if (!activeConversation || !conversations.some(c => c.id === activeConversation.id)) {
                activeConversation = conversations[0];
            } else {
                activeConversation = conversations.find(c => c.id === activeConversation.id);
            }
        }

        renderConversationsList();
        renderActiveConversation();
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

            const msgCount = (conv.messages || []).length;

            item.innerHTML = `
                <div class="min-w-0 flex-1 pr-2">
                    <div class="flex items-center gap-1.5 mb-1">
                        <span class="material-symbols-outlined text-[15px] ${isActive ? 'text-primary' : 'text-on-surface-variant'}">chat</span>
                        <h4 class="font-headline-md text-xs font-semibold text-on-surface truncate group-hover:text-primary transition-colors">
                            ${escapeHTML(conv.title || 'Conversation')}
                        </h4>
                    </div>
                    <div class="flex items-center gap-2 text-[10px] font-code-sm text-on-surface-variant/60">
                        <span>${timeAgo(conv.updatedAt)}</span>
                        <span>•</span>
                        <span>${msgCount} message${msgCount !== 1 ? 's' : ''}</span>
                    </div>
                </div>
                <button type="button" class="btn-del-conv p-1 text-on-surface-variant/40 hover:text-error hover:bg-error-container/20 rounded-md transition-colors opacity-0 group-hover:opacity-100" title="Delete conversation">
                    <span class="material-symbols-outlined text-[16px]">close</span>
                </button>
            `;

            // Click on conversation to switch
            item.addEventListener('click', (e) => {
                if (e.target.closest('.btn-del-conv')) return;
                activeConversation = conv;
                renderConversationsList();
                renderActiveConversation();
            });

            // Delete single conversation button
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
    // 5. RENDERING MESSAGES STREAM
    // ----------------------------------------------------
    function renderActiveConversation() {
        if (!chatStream || !activeConversation) return;

        // Update header title
        if (activeChatTitle) {
            activeChatTitle.innerHTML = `
                <span class="w-1.5 h-1.5 rounded-full bg-primary-container animate-pulse"></span>
                <span class="truncate max-w-[280px]">${escapeHTML(activeConversation.title || 'Active Chat')}</span>
            `;
        }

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
                <button type="button" class="empty-prompt-card p-3 rounded-xl bg-surface-container-low/70 hover:bg-surface-container-high border border-outline-variant/30 hover:border-primary/50 text-xs transition-all text-on-surface"
                    data-prompt="Summarize the core takeaways for this folder.">
                    <span class="text-primary font-semibold block mb-0.5">⚡ Summarize Notes</span>
                    <span class="text-[11px] text-on-surface-variant">Get a concise study outline</span>
                </button>
                <button type="button" class="empty-prompt-card p-3 rounded-xl bg-surface-container-low/70 hover:bg-surface-container-high border border-outline-variant/30 hover:border-primary/50 text-xs transition-all text-on-surface"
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
        isResponding = true;

        if (chatInput) chatInput.value = '';

        try {
            // Remove empty state if present
            const emptyStateEl = chatStream.querySelector('.empty-prompt-card');
            if (emptyStateEl) chatStream.innerHTML = '';

            // 1. Add User Message
            const userMsg = await window.ChatService.addMessage(activeConversation.id, 'user', cleanText);
            appendMessageToStream(userMsg, true);

            // Update conversation title in list if this was the first message
            renderConversationsList();

            // 2. Show Simulated Typing Indicator
            showTypingIndicator();

            // 3. Generate Simulated AI Reply
            const folderName = currentFolder ? currentFolder.name : 'this subject';
            const replyText = await window.ChatService.generateMockResponse(cleanText, folderName);

            removeTypingIndicator();

            // 4. Save & Render Assistant Message
            const assistantMsg = await window.ChatService.addMessage(activeConversation.id, 'assistant', replyText, true);
            appendMessageToStream(assistantMsg, true);

            renderConversationsList();
        } catch (err) {
            console.error('StudyOS: Chat message error', err);
            removeTypingIndicator();
            const errorDiv = document.createElement('div');
            errorDiv.className = 'text-center p-3 text-xs text-error bg-error-container/20 rounded-xl border border-error/40 my-2';
            errorDiv.textContent = 'Error processing message: ' + (err.message || 'Please try again.');
            chatStream.appendChild(errorDiv);
        } finally {
            isResponding = false;
        }
    }

    // ----------------------------------------------------
    // 7. CONVERSATION ACTIONS (CREATE / DELETE)
    // ----------------------------------------------------
    async function handleNewChat() {
        if (!folderId || !window.ChatService) return;
        try {
            const folderName = currentFolder ? currentFolder.name : 'Study';
            const newConv = await window.ChatService.createConversation(folderId, `${folderName} Chat`);
            activeConversation = newConv;
            await loadConversations();
            if (chatInput) chatInput.focus();
        } catch (err) {
            console.error('StudyOS: Failed to create conversation', err);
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
        try {
            await window.ChatService.deleteConversation(conversationPendingDeleteId);
            closeDeleteModal();
            await loadConversations();
        } catch (err) {
            console.error('StudyOS: Failed to delete conversation', err);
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
