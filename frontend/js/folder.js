/**
 * StudyOS - Folder AI Chat Controller (MongoDB-Backed Workspace with Context Attachments)
 * 
 * Manages the AI chat experience scoped to a specific folder:
 * - Persistent storage via ChatService & MongoDB Atlas
 * - Selective context attachment of Notes and Resources to conversations
 * - Multi-item browsing, selection, and live pill rendering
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

    // DOM Elements - Chat Workspace
    const conversationsList = document.getElementById('conversations-list');
    const newChatBtn = document.getElementById('new-chat-btn');
    const deleteChatBtn = document.getElementById('delete-chat-btn');
    const renameChatBtn = document.getElementById('rename-chat-btn');
    const chatStream = document.getElementById('chat-stream');
    const chatForm = document.getElementById('chat-form');
    const chatInput = document.getElementById('chat-input');
    const chatSendBtn = document.getElementById('chat-send-btn');
    const chatStopBtn = document.getElementById('chat-stop-btn');
    const activeChatTitle = document.getElementById('active-chat-title');
    const jumpToNotes = document.getElementById('jump-to-notes');
    const jumpToResources = document.getElementById('jump-to-resources');

    // DOM Elements - Context Attachments
    const openAttachmentsBtn = document.getElementById('open-attachments-btn');
    const attachmentsContextBar = document.getElementById('attachments-context-bar');
    const attachmentsModal = document.getElementById('attachments-modal');
    const attachmentsModalClose = document.getElementById('attachments-modal-close');
    const attachmentsModalCancel = document.getElementById('attachments-modal-cancel');
    const attachmentsModalConfirm = document.getElementById('attachments-modal-confirm');
    const tabNotesBtn = document.getElementById('tab-notes-btn');
    const tabResourcesBtn = document.getElementById('tab-resources-btn');
    const modalNotesList = document.getElementById('modal-notes-list');
    const modalResourcesList = document.getElementById('modal-resources-list');
    const modalNotesBadge = document.getElementById('modal-notes-badge');
    const modalResourcesBadge = document.getElementById('modal-resources-badge');
    const modalSelectionCount = document.getElementById('modal-selection-count');

    // Delete Modal Elements
    const deleteModal = document.getElementById('delete-chat-modal');
    const deleteCancel = document.getElementById('delete-chat-cancel');
    const deleteConfirm = document.getElementById('delete-chat-confirm');

    // State
    let currentFolder = null;
    let conversations = [];
    let activeConversation = null;
    let isResponding = false;
    let activeAbortController = null;
    let conversationPendingDeleteId = null;
    let activeSelectionRequestId = 0;

    // Attachments staged inside the modal (key: `${type}:${itemId}`, value: attachmentObject)
    let stagedAttachments = new Map();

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

    function stripHTMLToPlaintext(html) {
        if (!html || typeof html !== 'string') return '';
        const temp = document.createElement('div');
        temp.innerHTML = html;
        return (temp.textContent || temp.innerText || '').trim();
    }

    function getResourceIcon(filename = '') {
        const ext = '.' + filename.split('.').pop().toLowerCase();
        if (ext === '.pdf') return 'picture_as_pdf';
        if (['.txt', '.md'].includes(ext)) return 'article';
        if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) return 'image';
        if (['.pptx', '.ppt', '.ppsx'].includes(ext)) return 'slideshow';
        return 'attach_file';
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

    function setInputDisabled(disabled, showStop = false) {
        if (chatInput) chatInput.disabled = disabled;
        if (chatSendBtn) {
            chatSendBtn.disabled = disabled;
            if (showStop) {
                chatSendBtn.classList.add('hidden');
            } else {
                chatSendBtn.classList.remove('hidden');
            }
            if (disabled) {
                chatSendBtn.classList.add('opacity-50', 'cursor-not-allowed');
            } else {
                chatSendBtn.classList.remove('opacity-50', 'cursor-not-allowed');
            }
        }
        if (chatStopBtn) {
            if (showStop) {
                chatStopBtn.classList.remove('hidden');
            } else {
                chatStopBtn.classList.add('hidden');
            }
        }
        if (openAttachmentsBtn) {
            openAttachmentsBtn.disabled = disabled;
            if (disabled) {
                openAttachmentsBtn.classList.add('opacity-50', 'pointer-events-none');
            } else {
                openAttachmentsBtn.classList.remove('opacity-50', 'pointer-events-none');
            }
        }
    }

    function isNearBottom() {
        if (!chatStream) return true;
        return chatStream.scrollHeight - chatStream.scrollTop - chatStream.clientHeight < 96;
    }

    function scrollToBottomIfNeeded(wasNearBottom) {
        if (chatStream && wasNearBottom) {
            chatStream.scrollTop = chatStream.scrollHeight;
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
                // Initialize default conversation titled "New Chat" with 0 attachments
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
     * Select a conversation by ID and load its complete message history and attachments.
     */
    async function selectConversation(convId) {
        if (!convId || !window.ChatService) return;
        if (activeConversation && activeConversation.id !== convId && activeAbortController) {
            activeAbortController.abort();
        }
        const reqId = ++activeSelectionRequestId;

        // Check if full conversation with messages is in memory
        let conv = conversations.find(c => c.id === convId);

        activeConversation = conv || { id: convId, title: 'Chat', messages: [], attachments: [] };
        renderActiveConversationHeader();
        renderConversationsList();
        renderAttachmentsBar();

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
                renderAttachmentsBar();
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

            const attCount = Array.isArray(conv.attachments) ? conv.attachments.length : 0;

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
                        <span>${msgCount} msg${msgCount !== 1 ? 's' : ''}</span>
                        ${attCount > 0 ? `<span>•</span><span class="text-primary font-medium flex items-center gap-0.5"><span class="material-symbols-outlined text-[11px]">attachment</span>${attCount}</span>` : ''}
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
    // 5. ATTACHMENT PILLS & CONTEXT MANAGEMENT
    // ----------------------------------------------------
    function renderAttachmentsBar() {
        if (!attachmentsContextBar) return;

        const attachments = (activeConversation && Array.isArray(activeConversation.attachments))
            ? activeConversation.attachments
            : [];

        // Update attach button badge / active indicator
        if (openAttachmentsBtn) {
            if (attachments.length > 0) {
                openAttachmentsBtn.className = 'mr-2 p-2 rounded-xl bg-primary-container text-on-primary-container border border-primary transition-all flex items-center justify-center cursor-pointer shrink-0 shadow-sm';
            } else {
                openAttachmentsBtn.className = 'mr-2 p-2 rounded-xl bg-surface-variant/40 hover:bg-primary-container/20 text-on-surface-variant hover:text-primary border border-outline-variant/40 hover:border-primary/40 transition-all flex items-center justify-center cursor-pointer shrink-0';
            }
        }

        if (attachments.length === 0) {
            attachmentsContextBar.classList.add('hidden');
            attachmentsContextBar.innerHTML = '';
            return;
        }

        attachmentsContextBar.classList.remove('hidden');
        attachmentsContextBar.innerHTML = '';

        // Prefix header
        const label = document.createElement('span');
        label.className = 'text-[11px] font-code-sm text-on-surface-variant/70 flex items-center gap-1 shrink-0 mr-1';
        label.innerHTML = `
            <span class="material-symbols-outlined text-[13px] text-primary">tune</span>
            <span>Context (${attachments.length}):</span>
        `;
        attachmentsContextBar.appendChild(label);

        // Render each attachment pill
        attachments.forEach(att => {
            const isNote = att.type === 'note';
            const pill = document.createElement('span');
            pill.className = `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-label-md transition-all ${
                isNote
                    ? 'bg-primary-container/20 text-primary border border-primary-container/40'
                    : 'bg-surface-variant/60 text-on-surface border border-outline-variant/40'
            }`;

            const iconName = isNote ? 'description' : getResourceIcon(att.name);

            pill.innerHTML = `
                <span class="material-symbols-outlined text-[14px] shrink-0">${iconName}</span>
                <span class="max-w-[130px] sm:max-w-[160px] truncate" title="${escapeHTML(att.name)}">${escapeHTML(att.name)}</span>
                <span class="text-[9px] font-mono uppercase px-1 py-0.2 rounded bg-surface/50 opacity-70">${isNote ? 'Note' : 'File'}</span>
                <button type="button" class="btn-remove-att text-on-surface-variant hover:text-error transition-colors p-0.5 rounded cursor-pointer ml-0.5" title="Remove attachment">
                    <span class="material-symbols-outlined text-[13px]">close</span>
                </button>
            `;

            const removeBtn = pill.querySelector('.btn-remove-att');
            if (removeBtn) {
                removeBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    handleRemoveAttachment(att.itemId, att.type);
                });
            }

            attachmentsContextBar.appendChild(pill);
        });

        // "+ Add Context" button pill
        const addMoreBtn = document.createElement('button');
        addMoreBtn.type = 'button';
        addMoreBtn.id = 'btn-add-more-context';
        addMoreBtn.className = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-code-sm text-primary hover:bg-primary-container/20 border border-dashed border-primary/40 transition-colors cursor-pointer';
        addMoreBtn.innerHTML = `
            <span class="material-symbols-outlined text-[13px]">add</span>
            <span>Add More</span>
        `;
        addMoreBtn.addEventListener('click', openAttachmentsModal);
        attachmentsContextBar.appendChild(addMoreBtn);
    }

    async function handleRemoveAttachment(itemId, type) {
        if (!activeConversation || !window.ChatService) return;

        const updated = (activeConversation.attachments || []).filter(
            a => !(a.itemId === itemId && a.type === type)
        );

        try {
            await window.ChatService.updateAttachments(activeConversation.id, updated);
            activeConversation.attachments = updated;

            const convItem = conversations.find(c => c.id === activeConversation.id);
            if (convItem) convItem.attachments = updated;

            renderAttachmentsBar();
            renderConversationsList();

            if (window.StudyOSUI) {
                window.StudyOSUI.toast('Context attachment removed', 'info');
            }
        } catch (err) {
            console.error('StudyOS: Failed to remove attachment', err);
            if (window.StudyOSUI) {
                window.StudyOSUI.toast(err.message || 'Failed to remove attachment', 'error');
            }
        }
    }

    // ----------------------------------------------------
    // 6. ATTACHMENTS MODAL WORKFLOW
    // ----------------------------------------------------
    function openAttachmentsModal() {
        if (!activeConversation) return;

        // Populate staged attachments from active conversation
        stagedAttachments.clear();
        (activeConversation.attachments || []).forEach(a => {
            stagedAttachments.set(`${a.type}:${a.itemId}`, { ...a });
        });

        // Switch to Notes tab by default
        switchModalTab('notes');

        if (attachmentsModal) {
            attachmentsModal.classList.remove('hidden');
        }

        loadAndRenderAttachmentsModal();
    }

    function closeAttachmentsModal() {
        if (attachmentsModal) {
            attachmentsModal.classList.add('hidden');
        }
        stagedAttachments.clear();
    }

    function switchModalTab(tab) {
        if (!tabNotesBtn || !tabResourcesBtn || !modalNotesList || !modalResourcesList) return;

        if (tab === 'notes') {
            tabNotesBtn.className = 'flex-1 py-1.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-primary-container/20 text-primary border border-primary-container/40 transition-all cursor-pointer';
            tabResourcesBtn.className = 'flex-1 py-1.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/40 border border-outline-variant/30 transition-all cursor-pointer';
            modalNotesList.classList.remove('hidden');
            modalResourcesList.classList.add('hidden');
        } else {
            tabResourcesBtn.className = 'flex-1 py-1.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-primary-container/20 text-primary border border-primary-container/40 transition-all cursor-pointer';
            tabNotesBtn.className = 'flex-1 py-1.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/40 border border-outline-variant/30 transition-all cursor-pointer';
            modalResourcesList.classList.remove('hidden');
            modalNotesList.classList.add('hidden');
        }
    }

    function updateModalSelectionCount() {
        if (!modalSelectionCount) return;
        const count = stagedAttachments.size;
        modalSelectionCount.textContent = `${count} item${count !== 1 ? 's' : ''} selected`;
    }

    async function loadAndRenderAttachmentsModal() {
        if (!modalNotesList || !modalResourcesList) return;

        modalNotesList.innerHTML = '<div class="p-6 text-center text-xs text-on-surface-variant">Loading folder notes...</div>';
        modalResourcesList.innerHTML = '<div class="p-6 text-center text-xs text-on-surface-variant">Loading folder resources...</div>';

        let notes = [];
        let resources = [];

        try {
            if (window.NotesService && typeof window.NotesService.getNotesByFolder === 'function') {
                notes = await window.NotesService.getNotesByFolder(folderId);
            }
        } catch (e) {
            console.error('StudyOS: Failed to load notes for modal:', e);
        }

        try {
            if (window.ResourcesService && typeof window.ResourcesService.getResourcesByFolder === 'function') {
                resources = await window.ResourcesService.getResourcesByFolder(folderId);
            }
        } catch (e) {
            console.error('StudyOS: Failed to load resources for modal:', e);
        }

        if (modalNotesBadge) modalNotesBadge.textContent = notes.length;
        if (modalResourcesBadge) modalResourcesBadge.textContent = resources.length;

        renderModalNotes(notes);
        renderModalResources(resources);
        updateModalSelectionCount();
    }

    function renderModalNotes(notes) {
        if (!modalNotesList) return;
        modalNotesList.innerHTML = '';

        if (notes.length === 0) {
            modalNotesList.innerHTML = `
                <div class="p-6 text-center text-xs text-on-surface-variant/70 border border-dashed border-outline-variant/30 rounded-xl my-2">
                    <span class="material-symbols-outlined text-[24px] text-on-surface-variant/40 block mb-1">note_stack</span>
                    No notes found in this folder. Create notes in the Notes workspace to attach them as context.
                </div>
            `;
            return;
        }

        notes.forEach(note => {
            const isChecked = stagedAttachments.has(`note:${note.id}`);
            const plainSnippet = stripHTMLToPlaintext(note.content).slice(0, 100);

            const row = document.createElement('label');
            row.className = `p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${
                isChecked
                    ? 'bg-primary-container/15 border-primary-container/50'
                    : 'bg-surface-variant/30 border-outline-variant/30 hover:border-outline-variant/60 hover:bg-surface-variant/50'
            }`;

            row.innerHTML = `
                <div class="flex items-start gap-2.5 min-w-0 flex-1">
                    <span class="material-symbols-outlined text-[18px] text-primary shrink-0 mt-0.5">description</span>
                    <div class="min-w-0 flex-1">
                        <h4 class="text-xs font-semibold text-on-surface truncate">${escapeHTML(note.title || 'Untitled Note')}</h4>
                        <p class="text-[11px] text-on-surface-variant/70 truncate mt-0.5">${escapeHTML(plainSnippet || 'Empty note content')}</p>
                    </div>
                </div>
                <input type="checkbox" class="modal-checkbox rounded bg-surface-variant border-outline-variant text-primary focus:ring-primary w-4 h-4 cursor-pointer shrink-0"
                    data-type="note" data-id="${note.id}" data-name="${escapeHTML(note.title || 'Untitled Note')}" ${isChecked ? 'checked' : ''}>
            `;

            const checkbox = row.querySelector('.modal-checkbox');
            checkbox.addEventListener('change', () => {
                const key = `note:${note.id}`;
                if (checkbox.checked) {
                    stagedAttachments.set(key, {
                        type: 'note',
                        itemId: note.id,
                        name: note.title || 'Untitled Note',
                        mimeType: 'text/html'
                    });
                    row.className = 'p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all bg-primary-container/15 border-primary-container/50';
                } else {
                    stagedAttachments.delete(key);
                    row.className = 'p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all bg-surface-variant/30 border-outline-variant/30 hover:border-outline-variant/60 hover:bg-surface-variant/50';
                }
                updateModalSelectionCount();
            });

            modalNotesList.appendChild(row);
        });
    }

    function renderModalResources(resources) {
        if (!modalResourcesList) return;
        modalResourcesList.innerHTML = '';

        if (resources.length === 0) {
            modalResourcesList.innerHTML = `
                <div class="p-6 text-center text-xs text-on-surface-variant/70 border border-dashed border-outline-variant/30 rounded-xl my-2">
                    <span class="material-symbols-outlined text-[24px] text-on-surface-variant/40 block mb-1">upload_file</span>
                    No resources uploaded to this folder. Upload documents in the Resources workspace to attach them as context.
                </div>
            `;
            return;
        }

        resources.forEach(res => {
            const isChecked = stagedAttachments.has(`resource:${res.id}`);
            const iconName = getResourceIcon(res.name);
            const ext = (res.name || '').includes('.') ? ('.' + res.name.split('.').pop().toLowerCase()) : '';
            const isExtractableText = ['.txt', '.md'].includes(ext);

            const row = document.createElement('label');
            row.className = `p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${
                isChecked
                    ? 'bg-primary-container/15 border-primary-container/50'
                    : 'bg-surface-variant/30 border-outline-variant/30 hover:border-outline-variant/60 hover:bg-surface-variant/50'
            }`;

            row.innerHTML = `
                <div class="flex items-start gap-2.5 min-w-0 flex-1">
                    <span class="material-symbols-outlined text-[18px] text-primary shrink-0 mt-0.5">${iconName}</span>
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5">
                            <h4 class="text-xs font-semibold text-on-surface truncate">${escapeHTML(res.name)}</h4>
                            <span class="text-[9px] font-mono px-1 py-0.2 rounded ${isExtractableText ? 'bg-primary/20 text-primary' : 'bg-surface-variant text-on-surface-variant'}">${ext.toUpperCase().replace('.', '') || 'FILE'}</span>
                        </div>
                        <p class="text-[11px] text-on-surface-variant/70 truncate mt-0.5">
                            ${isExtractableText ? 'Full text readable as context' : 'Binary document: metadata included as reference'}
                        </p>
                    </div>
                </div>
                <input type="checkbox" class="modal-checkbox rounded bg-surface-variant border-outline-variant text-primary focus:ring-primary w-4 h-4 cursor-pointer shrink-0"
                    data-type="resource" data-id="${res.id}" data-name="${escapeHTML(res.name)}" data-mime="${res.mimeType || ''}" ${isChecked ? 'checked' : ''}>
            `;

            const checkbox = row.querySelector('.modal-checkbox');
            checkbox.addEventListener('change', () => {
                const key = `resource:${res.id}`;
                if (checkbox.checked) {
                    stagedAttachments.set(key, {
                        type: 'resource',
                        itemId: res.id,
                        name: res.name,
                        mimeType: res.mimeType || ''
                    });
                    row.className = 'p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all bg-primary-container/15 border-primary-container/50';
                } else {
                    stagedAttachments.delete(key);
                    row.className = 'p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all bg-surface-variant/30 border-outline-variant/30 hover:border-outline-variant/60 hover:bg-surface-variant/50';
                }
                updateModalSelectionCount();
            });

            modalResourcesList.appendChild(row);
        });
    }

    async function handleConfirmAttachmentsModal() {
        if (!activeConversation || !window.ChatService) return;

        const newAttachments = Array.from(stagedAttachments.values());

        try {
            await window.ChatService.updateAttachments(activeConversation.id, newAttachments);
            activeConversation.attachments = newAttachments;

            const convItem = conversations.find(c => c.id === activeConversation.id);
            if (convItem) convItem.attachments = newAttachments;

            closeAttachmentsModal();
            renderAttachmentsBar();
            renderConversationsList();

            if (window.StudyOSUI) {
                window.StudyOSUI.toast(`Context updated (${newAttachments.length} item${newAttachments.length !== 1 ? 's' : ''})`, 'success');
            }
        } catch (err) {
            console.error('StudyOS: Failed to apply attachments', err);
            if (window.StudyOSUI) {
                window.StudyOSUI.toast(err.message || 'Failed to update attachments', 'error');
            }
        }
    }

    // ----------------------------------------------------
    // 8. RENDERING MESSAGES STREAM & HEADER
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
                Ask questions, review key concepts, generate flashcards, or attach your notes and resources as context.
            </p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full text-left">
                <button type="button" class="empty-prompt-card p-3 rounded-xl bg-surface-container-low/70 hover:bg-surface-container-high border border-outline-variant/30 hover:border-primary/50 text-xs transition-all text-on-surface cursor-pointer"
                    data-prompt="Summarize the core takeaways for this folder.">
                    <span class="text-primary font-semibold block mb-0.5">⚡ Summarize Notes</span>
                    <span class="text-[11px] text-on-surface-variant">Get a concise study outline</span>
                </button>
                <button type="button" class="empty-prompt-card p-3 rounded-xl bg-surface-container-low/70 hover:bg-surface-container-high border border-outline-variant/30 hover:border-primary/50 text-xs transition-all text-on-surface cursor-pointer"
                    data-prompt="Generate key flashcards and definitions for this topic.">
                    <span class="text-primary font-semibold block mb-0.5">🗂️ Key Flashcards</span>
                    <span class="text-[11px] text-on-surface-variant">Build an active-recall deck</span>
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

    function renderMarkdownSafe(content, citations = [], options = {}) {
        let html;
        if (window.StudyOSMarkdown && typeof window.StudyOSMarkdown.render === 'function') {
            html = window.StudyOSMarkdown.render(content, citations, options);
        } else {
            html = `<p class="whitespace-pre-wrap">${escapeHTML(content)}</p>`;
        }

        // Preserve flashcard deck deep-link buttons on deck generation summaries
        return html.replace(
            /(\/flashcards\.html\?deck=[a-f0-9]{24})/gi,
            '<a href="$1" class="inline-flex items-center gap-1 mt-1 px-3 py-1.5 rounded-xl bg-primary-container text-on-primary-container font-semibold text-xs hover:brightness-110 transition-all no-underline shadow-sm"><span class="material-symbols-outlined text-[15px]">style</span><span>Open Flashcard Deck</span></a>'
        );
    }

    function buildNoticesHTML(notices) {
        if (!Array.isArray(notices) || notices.length === 0) return '';
        return notices
            .map(n => `<div class="text-[11px] text-on-surface-variant/75 flex items-center gap-1 mt-1"><span aria-hidden="true">⚠</span><span>${escapeHTML(n.message || n.name || 'Notice')}</span></div>`)
            .join('');
    }

    function buildSourcesHTML(citations) {
        if (!Array.isArray(citations) || citations.length === 0) return '';
        const uniqueNames = [];
        const seen = new Set();
        for (const c of citations) {
            const name = c?.name || 'Source';
            const key = `${c?.sourceType || ''}:${c?.sourceId || name}`;
            if (!seen.has(key)) {
                seen.add(key);
                uniqueNames.push(name);
            }
        }
        if (uniqueNames.length === 0) return '';
        const pills = uniqueNames
            .map(n => `<span class="px-1.5 py-0.5 rounded bg-surface-container-highest/70 text-on-surface-variant border border-outline-variant/30">${escapeHTML(n)}</span>`)
            .join('');
        return `<div class="mt-2 pt-2 border-t border-outline-variant/20 flex items-center flex-wrap gap-1.5 text-[10px] text-on-surface-variant/80"><span class="font-semibold uppercase tracking-wider text-on-surface-variant/60">Sources:</span>${pills}</div>`;
    }

    function populateAssistantBubble(msgDiv, msg, options = {}) {
        const contentEl = msgDiv.querySelector('.chat-content');
        const noticesEl = msgDiv.querySelector('.msg-notices');
        const sourcesEl = msgDiv.querySelector('.msg-sources');
        const statusEl = msgDiv.querySelector('.streaming-status');
        const incompleteEl = msgDiv.querySelector('.msg-incomplete-badge');
        const timeEl = msgDiv.querySelector('.msg-timestamp');

        if (statusEl) {
            if (options.streamingStatusText) {
                statusEl.textContent = options.streamingStatusText;
                statusEl.classList.remove('hidden');
            } else {
                statusEl.textContent = '';
                statusEl.classList.add('hidden');
            }
        }

        if (contentEl) {
            if (msg.content) {
                contentEl.innerHTML = renderMarkdownSafe(msg.content, msg.citations || [], {
                    hideCitations: Boolean(options.hideCitations)
                });
                if (window.StudyOSMarkdown && typeof window.StudyOSMarkdown.typeset === 'function') {
                    window.StudyOSMarkdown.typeset(contentEl);
                } else {
                    renderMathIfAvailable(contentEl);
                }
            } else if (!options.streamingStatusText) {
                contentEl.innerHTML = '';
            }
        }

        if (noticesEl) {
            noticesEl.innerHTML = buildNoticesHTML(msg.notices);
        }

        if (sourcesEl) {
            sourcesEl.innerHTML = options.hideCitations ? '' : buildSourcesHTML(msg.citations);
        }

        if (incompleteEl) {
            if (msg.isIncomplete) {
                incompleteEl.classList.remove('hidden');
            } else {
                incompleteEl.classList.add('hidden');
            }
        }

        if (timeEl && msg.timestamp) {
            timeEl.textContent = timeAgo(msg.timestamp);
        }
    }

    function createAssistantBubbleElement(msg = {}) {
        const isSimulated = Boolean(msg.isSimulated);
        const msgDiv = document.createElement('div');
        msgDiv.className = 'flex gap-3 max-w-[92%] md:max-w-[85%] self-start';
        msgDiv.innerHTML = `
            <div class="w-7 h-7 rounded-full bg-primary-container/20 flex-shrink-0 flex items-center justify-center border border-primary-container/50 mt-0.5 text-primary shadow-sm">
                <span class="material-symbols-outlined text-[15px]">smart_toy</span>
            </div>
            <div class="bg-surface-variant/40 border border-outline-variant/30 rounded-2xl rounded-tl-sm p-3.5 text-xs md:text-sm text-on-surface leading-relaxed shadow-sm w-full min-w-0">
                <div class="flex items-center gap-2 mb-2 flex-wrap">
                    <span class="text-xs font-semibold text-primary">StudyOS Assistant</span>
                    ${isSimulated ? `
                    <span class="text-[9px] font-mono px-1.5 py-0.2 rounded bg-primary-container/20 text-primary border border-primary-container/30 uppercase">
                        Simulated AI
                    </span>` : ''}
                    <span class="streaming-status hidden text-[11px] font-code-sm text-on-surface-variant/75 animate-pulse"></span>
                </div>
                <div class="chat-content leading-relaxed break-words"></div>
                <div class="msg-notices"></div>
                <div class="msg-sources"></div>
                <div class="flex items-center gap-2 mt-2">
                    <span class="msg-timestamp text-[10px] font-code-sm text-on-surface-variant/60">${timeAgo(msg.timestamp)}</span>
                    <span class="msg-incomplete-badge ${msg.isIncomplete ? '' : 'hidden'} text-[10px] font-code-sm px-1.5 py-0.5 rounded bg-surface-container-highest/60 text-on-surface-variant/75 border border-outline-variant/30">Stopped</span>
                </div>
            </div>
        `;
        return msgDiv;
    }

    function appendMessageToStream(msg, shouldScroll = true) {
        const isUser = msg.role === 'user';
        const msgDiv = isUser ? document.createElement('div') : createAssistantBubbleElement(msg);

        if (isUser) {
            msgDiv.className = 'flex gap-3 max-w-[92%] md:max-w-[85%] self-end flex-row-reverse';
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
            populateAssistantBubble(msgDiv, msg);
        }

        chatStream.appendChild(msgDiv);
        scrollToBottomIfNeeded(shouldScroll);
        return msgDiv;
    }

    let typingIndicatorElement = null;
    function showTypingIndicator(customMessage = 'Thinking...') {
        if (typingIndicatorElement) {
            const labelEl = typingIndicatorElement.querySelector('.typing-label');
            if (labelEl) labelEl.textContent = customMessage;
            return;
        }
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
                <span class="typing-label text-[11px] font-code-sm text-on-surface-variant/70 ml-2">${escapeHTML(customMessage)}</span>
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

    function isFlashcardGenerationPrompt(text) {
        if (!text || typeof text !== 'string') return false;
        const lower = text.toLowerCase();
        if (!/\bflash\s*cards?\b/i.test(lower)) return false;
        return /\b(create|generate|make|build|turn|convert|produce|give|prepare)\b/i.test(lower);
    }

    function mapFriendlyAiError(errPayload) {
        const code = errPayload?.code;
        if (code === 'RATE_LIMITED') {
            const wait = errPayload.retryAfterSeconds ? ` Try again in ${errPayload.retryAfterSeconds}s.` : '';
            return `Rate limit reached.${wait}`;
        }
        if (code === 'AI_BUSY') {
            return errPayload.message || 'Gemini is busy right now. Please try again in a moment.';
        }
        if (code === 'AI_NOT_CONFIGURED') {
            return 'AI assistant is not configured on the server yet.';
        }
        if (code === 'AI_QUOTA') {
            return errPayload.message || 'The AI service is busy or the quota was reached. Try again shortly.';
        }
        if (code === 'AI_BLOCKED') {
            return errPayload.message || "I can't help with that request.";
        }
        if (code === 'RESPONSE_IN_PROGRESS') {
            return 'A response is already being generated for this conversation.';
        }
        return errPayload?.message || 'Error generating response. Please try again.';
    }

    // ----------------------------------------------------
    // 9. MESSAGE SENDING WORKFLOW (REAL AI STREAMING + FLASHCARDS)
    // ----------------------------------------------------
    async function submitMessage(text) {
        if (!text || !text.trim() || isResponding || !activeConversation) return;

        const cleanText = text.trim();
        const targetConvId = activeConversation.id;
        const convItem = conversations.find(c => c.id === targetConvId);

        isResponding = true;
        if (chatInput) chatInput.value = '';

        // Remove empty state if currently displayed
        const emptyStateEl = chatStream.querySelector('.empty-prompt-card');
        if (emptyStateEl) chatStream.innerHTML = '';

        // Branch A: Flashcard Deck Generation (preserved)
        if (isFlashcardGenerationPrompt(cleanText)) {
            setInputDisabled(true, false);
            try {
                const userMsgResult = await window.ChatService.addMessage(targetConvId, 'user', cleanText);

                if (convItem) {
                    convItem.title = userMsgResult.conversationTitle;
                    convItem.messageCount = (convItem.messageCount || 0) + 1;
                    convItem.updatedAt = userMsgResult.timestamp;
                }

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
                    showTypingIndicator('Creating your flashcards...');
                }

                const genRes = await fetch('/api/flashcards/generate', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Accept': 'application/json'
                    },
                    credentials: 'same-origin',
                    body: JSON.stringify({
                        conversationId: targetConvId,
                        folderId,
                        prompt: cleanText
                    })
                });

                if (!genRes.ok) {
                    const errBody = await genRes.json().catch(() => ({}));
                    throw new Error(errBody.message || 'Failed to generate flashcards.');
                }

                const genData = await genRes.json();
                const createdDeck = genData.deck || genData;

                if (activeConversation && activeConversation.id === targetConvId) {
                    removeTypingIndicator();
                }

                const deckLink = `/flashcards.html?deck=${encodeURIComponent(createdDeck.id)}`;
                const modeNote = createdDeck.isSimulated
                    ? ' (synthesized using StudyOS simulated card generator from your conversation context)'
                    : '';
                const summaryMsg =
                    `Created flashcard deck **"${createdDeck.title}"** (${createdDeck.cardCount} cards • ${createdDeck.subject})${modeNote}.\n\n` +
                    `${deckLink}`;

                const assistantMsgResult = await window.ChatService.addMessage(
                    targetConvId,
                    'assistant',
                    summaryMsg,
                    Boolean(createdDeck.isSimulated)
                );

                if (convItem) {
                    convItem.messageCount = (convItem.messageCount || 0) + 1;
                    convItem.updatedAt = assistantMsgResult.timestamp;
                }

                if (activeConversation && activeConversation.id === targetConvId) {
                    if (!activeConversation.messages.some(m => m.id === assistantMsgResult.id)) {
                        activeConversation.messages.push(assistantMsgResult);
                    }
                    appendMessageToStream(assistantMsgResult, true);
                    renderConversationsList();
                }

                if (window.StudyOSUI) {
                    window.StudyOSUI.toast(`Created "${createdDeck.title}" (${createdDeck.cardCount} cards). Opening study mode...`, 'success');
                }

                setTimeout(() => {
                    window.location.href = deckLink;
                }, 450);
            } catch (err) {
                console.error('StudyOS: Flashcard generation workflow error', err);
                removeTypingIndicator();
                if (activeConversation && activeConversation.id === targetConvId) {
                    const errorDiv = document.createElement('div');
                    errorDiv.className = 'text-center p-3 text-xs text-error bg-error-container/20 rounded-xl border border-error/40 my-2';
                    errorDiv.textContent = 'Error processing message: ' + (err.message || 'Please try again.');
                    chatStream.appendChild(errorDiv);
                }
                if (window.StudyOSUI) {
                    window.StudyOSUI.toast(err.message || 'Failed to generate flashcards', 'error');
                }
            } finally {
                isResponding = false;
                setInputDisabled(false, false);
                if (chatInput) chatInput.focus();
            }
            return;
        }

        // Branch B: Real Gemini SSE Streaming Chat
        setInputDisabled(true, true);
        activeAbortController = new AbortController();

        const optimisticUserEl = appendMessageToStream({
            role: 'user',
            content: cleanText,
            timestamp: new Date().toISOString()
        }, true);

        const streamingBubble = createAssistantBubbleElement({
            timestamp: new Date().toISOString(),
            isSimulated: false
        });
        chatStream.appendChild(streamingBubble);
        populateAssistantBubble(streamingBubble, { content: '', notices: [] }, {
            streamingStatusText: 'Thinking…',
            hideCitations: true
        });
        scrollToBottomIfNeeded(true);

        let streamText = '';
        let streamNotices = [];
        let streamStatusText = 'Thinking…';
        let rafId = null;
        let renderDelayTimer = null;
        let lastRenderAt = 0;
        let finished = false;
        let userStopped = false;

        const cancelScheduledRender = () => {
            if (rafId !== null) {
                cancelAnimationFrame(rafId);
                rafId = null;
            }
            if (renderDelayTimer !== null) {
                clearTimeout(renderDelayTimer);
                renderDelayTimer = null;
            }
        };

        const onStopClick = () => {
            if (!activeAbortController || finished) return;
            userStopped = true;
            activeAbortController.abort();
        };

        if (chatStopBtn) {
            chatStopBtn.addEventListener('click', onStopClick, { once: true });
        }

        const flushStreamRender = () => {
            rafId = null;
            renderDelayTimer = null;
            if (!activeConversation || activeConversation.id !== targetConvId) return;
            const nearBottom = isNearBottom();
            lastRenderAt = performance.now();
            populateAssistantBubble(
                streamingBubble,
                {
                    content: streamText,
                    notices: streamNotices,
                    timestamp: new Date().toISOString()
                },
                {
                    streamingStatusText: streamText ? '' : streamStatusText,
                    hideCitations: true
                }
            );
            scrollToBottomIfNeeded(nearBottom);
        };

        const scheduleStreamRender = () => {
            if (rafId !== null || renderDelayTimer !== null) return;
            const elapsed = performance.now() - lastRenderAt;
            if (elapsed >= 80) {
                rafId = requestAnimationFrame(flushStreamRender);
            } else {
                const waitMs = Math.max(16, 80 - elapsed);
                renderDelayTimer = setTimeout(() => {
                    renderDelayTimer = null;
                    rafId = requestAnimationFrame(flushStreamRender);
                }, waitMs);
            }
        };

        try {
            await window.ChatService.respond(targetConvId, cleanText, {
                signal: activeAbortController.signal,
                onStatus: (payload) => {
                    streamStatusText = payload?.stage === 'reading_sources'
                        ? 'Reading attached sources…'
                        : 'Thinking…';
                    if (!streamText && activeConversation && activeConversation.id === targetConvId) {
                        populateAssistantBubble(
                            streamingBubble,
                            { content: '', notices: streamNotices },
                            { streamingStatusText: streamStatusText, hideCitations: true }
                        );
                    }
                },
                onMeta: (payload) => {
                    streamNotices = Array.isArray(payload?.notices) ? payload.notices : [];
                    if (activeConversation && activeConversation.id === targetConvId) {
                        populateAssistantBubble(
                            streamingBubble,
                            { content: streamText, notices: streamNotices },
                            { streamingStatusText: streamText ? '' : streamStatusText, hideCitations: true }
                        );
                    }
                },
                onDelta: (payload) => {
                    if (payload && payload.text) {
                        streamText += payload.text;
                        scheduleStreamRender();
                    }
                },
                onDone: (payload) => {
                    finished = true;
                    cancelScheduledRender();

                    const userMsg = payload?.userMessage;
                    const assistantMsg = payload?.message;

                    if (convItem) {
                        if (payload?.conversation?.title) convItem.title = payload.conversation.title;
                        if (typeof payload?.conversation?.messageCount === 'number') {
                            convItem.messageCount = payload.conversation.messageCount;
                        }
                        if (assistantMsg?.timestamp) convItem.updatedAt = assistantMsg.timestamp;
                        if (Array.isArray(convItem.messages) && convItem.messages.length > 0) {
                            if (userMsg && !convItem.messages.some(m => m.id === userMsg.id)) {
                                convItem.messages.push(userMsg);
                            }
                            if (assistantMsg && !convItem.messages.some(m => m.id === assistantMsg.id)) {
                                convItem.messages.push(assistantMsg);
                            }
                        }
                    }

                    if (activeConversation && activeConversation.id === targetConvId) {
                        if (payload?.conversation?.title) {
                            activeConversation.title = payload.conversation.title;
                        }
                        if (!Array.isArray(activeConversation.messages)) {
                            activeConversation.messages = [];
                        }
                        if (userMsg && !activeConversation.messages.some(m => m.id === userMsg.id)) {
                            activeConversation.messages.push(userMsg);
                        }
                        if (assistantMsg && !activeConversation.messages.some(m => m.id === assistantMsg.id)) {
                            activeConversation.messages.push(assistantMsg);
                        }

                        const nearBottom = isNearBottom();
                        if (assistantMsg) {
                            populateAssistantBubble(streamingBubble, assistantMsg, {
                                streamingStatusText: '',
                                hideCitations: false
                            });
                        }
                        renderActiveConversationHeader();
                        renderConversationsList();
                        scrollToBottomIfNeeded(nearBottom);
                    }
                },
                onError: (errPayload) => {
                    finished = true;
                    cancelScheduledRender();

                    const friendlyMsg = mapFriendlyAiError(errPayload);
                    if (activeConversation && activeConversation.id === targetConvId) {
                        if (!streamText) {
                            streamingBubble.remove();
                        } else {
                            populateAssistantBubble(
                                streamingBubble,
                                {
                                    content: streamText,
                                    notices: streamNotices,
                                    isIncomplete: true,
                                    timestamp: new Date().toISOString()
                                },
                                { streamingStatusText: '', hideCitations: true }
                            );
                        }

                        const errBanner = document.createElement('div');
                        errBanner.className = 'flex items-center justify-between gap-3 p-3 text-xs text-error bg-error-container/20 rounded-xl border border-error/40 my-1 self-start max-w-[85%]';
                        errBanner.innerHTML = `
                            <span>${escapeHTML(friendlyMsg)}</span>
                            <button type="button" class="btn-retry-ai shrink-0 px-2.5 py-1 rounded-lg bg-error/20 hover:bg-error/30 text-on-error-container font-semibold cursor-pointer">Retry</button>
                        `;
                        errBanner.querySelector('.btn-retry-ai').addEventListener('click', () => {
                            errBanner.remove();
                            if (!streamText && optimisticUserEl && optimisticUserEl.parentNode) {
                                optimisticUserEl.remove();
                            }
                            submitMessage(cleanText);
                        });
                        chatStream.appendChild(errBanner);
                        scrollToBottomIfNeeded(true);
                    }

                    if (window.StudyOSUI) {
                        window.StudyOSUI.toast(friendlyMsg, 'error');
                    }
                }
            });

            // Handle user clicking Stop (or switching away mid-stream)
            if ((userStopped || activeAbortController.signal.aborted) && !finished) {
                cancelScheduledRender();
                if (convItem && Array.isArray(convItem.messages)) {
                    // Force fresh reload on revisit so server-saved partial response matches DB
                    convItem.messages = [];
                }
                if (activeConversation && activeConversation.id === targetConvId) {
                    if (!streamText) {
                        streamingBubble.remove();
                        if (optimisticUserEl && optimisticUserEl.parentNode) {
                            optimisticUserEl.remove();
                        }
                    } else {
                        populateAssistantBubble(
                            streamingBubble,
                            {
                                content: streamText,
                                notices: streamNotices,
                                isIncomplete: true,
                                timestamp: new Date().toISOString()
                            },
                            { streamingStatusText: '', hideCitations: true }
                        );
                    }
                }
            }
        } finally {
            if (chatStopBtn) chatStopBtn.removeEventListener('click', onStopClick);
            cancelScheduledRender();
            activeAbortController = null;
            isResponding = false;
            setInputDisabled(false, false);
            if (chatInput) chatInput.focus();
        }
    }

    // ----------------------------------------------------
    // 10. CONVERSATION ACTIONS (CREATE, RENAME, DELETE)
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
    // 11. EVENT LISTENERS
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

    // Context Attachments button
    if (openAttachmentsBtn) {
        openAttachmentsBtn.addEventListener('click', openAttachmentsModal);
    }

    // Context Attachments modal controls
    if (attachmentsModalClose) attachmentsModalClose.addEventListener('click', closeAttachmentsModal);
    if (attachmentsModalCancel) attachmentsModalCancel.addEventListener('click', closeAttachmentsModal);
    if (attachmentsModalConfirm) attachmentsModalConfirm.addEventListener('click', handleConfirmAttachmentsModal);
    if (tabNotesBtn) tabNotesBtn.addEventListener('click', () => switchModalTab('notes'));
    if (tabResourcesBtn) tabResourcesBtn.addEventListener('click', () => switchModalTab('resources'));
    if (attachmentsModal) {
        attachmentsModal.addEventListener('click', (e) => {
            if (e.target === attachmentsModal) closeAttachmentsModal();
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
