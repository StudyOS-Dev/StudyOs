/**
 * StudyOS - Folder Notes Listing Controller
 * 
 * Manages the dedicated folder notes browsing view:
 * - Fetches notes scoped to the active folder using NotesService.getNotesByFolder(folderId)
 * - Renders responsive note cards with sanitized plaintext previews and timestamps
 * - Provides real-time search and sorting
 * - Links seamlessly into the existing notes.html editor with noteId and folderId
 * - Supports creating notes in the current folder, duplicating, and deleting
 */

document.addEventListener('DOMContentLoaded', async () => {
    'use strict';

    // ----------------------------------------------------
    // 1. STATE & DOM REFERENCES
    // ----------------------------------------------------
    const urlParams = new URLSearchParams(window.location.search);
    const folderId = urlParams.get('id');

    const searchInput = document.getElementById('search-notes-input');
    const sortSelect = document.getElementById('sort-notes-select');
    const createNoteBtn = document.getElementById('create-note-btn');
    const emptyCreateBtn = document.getElementById('empty-create-note-btn');
    const notesGrid = document.getElementById('notes-grid');
    const notesEmpty = document.getElementById('notes-empty');
    const notesLoading = document.getElementById('notes-loading');
    const notesCountBadge = document.getElementById('notes-count-badge');

    // Delete Modal elements
    const deleteModal = document.getElementById('delete-modal');
    const deleteNoteTitleEl = document.getElementById('delete-note-title');
    const deleteModalCancel = document.getElementById('delete-modal-cancel');
    const deleteModalConfirm = document.getElementById('delete-modal-confirm');

    let allFolderNotes = [];
    let notePendingDeleteId = null;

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

    function stripHTMLToPlaintext(html) {
        if (!html || typeof html !== 'string') return 'No additional text';
        const temp = document.createElement('div');
        temp.innerHTML = html;
        const text = (temp.textContent || temp.innerText || '').trim();
        return text || 'No additional text';
    }

    function timeAgo(date) {
        const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
        if (seconds < 60) return 'just now';
        const minutes = Math.floor(seconds / 60);
        if (minutes < 60) return `${minutes}m ago`;
        const hours = Math.floor(minutes / 60);
        if (hours < 24) return `${hours}h ago`;
        const days = Math.floor(hours / 24);
        if (days < 30) return `${days}d ago`;
        return new Date(date).toLocaleDateString();
    }

    // ----------------------------------------------------
    // 3. DATA LOADING & RENDERING
    // ----------------------------------------------------
    async function loadFolderNotes() {
        if (!folderId) {
            notesLoading.classList.add('hidden');
            notesEmpty.classList.remove('hidden');
            return;
        }

        try {
            notesLoading.classList.remove('hidden');
            notesGrid.classList.add('hidden');
            notesEmpty.classList.add('hidden');

            allFolderNotes = await window.NotesService.getNotesByFolder(folderId);
            renderNotes();
        } catch (err) {
            console.error('StudyOS: Failed to load folder notes', err);
            notesLoading.innerHTML = `
                <div class="text-error text-center p-6">
                    <span class="material-symbols-outlined text-3xl mb-2">error</span>
                    <p class="text-xs">Error loading notes. Please refresh.</p>
                </div>
            `;
        } finally {
            notesLoading.classList.add('hidden');
        }
    }

    function renderNotes() {
        const query = searchInput ? searchInput.value.trim().toLowerCase() : '';
        const sortBy = sortSelect ? sortSelect.value : 'recent';

        // 1. Filter
        let filtered = allFolderNotes.filter(note => {
            const titleMatch = (note.title || '').toLowerCase().includes(query);
            const contentPlain = stripHTMLToPlaintext(note.content).toLowerCase();
            const contentMatch = contentPlain.includes(query);
            return titleMatch || contentMatch;
        });

        // 2. Sort
        filtered.sort((a, b) => {
            if (sortBy === 'title') {
                return (a.title || '').localeCompare(b.title || '');
            } else if (sortBy === 'newest') {
                return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
            } else {
                // 'recent' by default (updatedAt)
                return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
            }
        });

        // Update badge
        if (notesCountBadge) {
            notesCountBadge.textContent = `${allFolderNotes.length} Note${allFolderNotes.length !== 1 ? 's' : ''}`;
        }

        // 3. Render Empty State or Cards Grid
        if (filtered.length === 0) {
            notesGrid.classList.add('hidden');
            notesEmpty.classList.remove('hidden');
            return;
        }

        notesEmpty.classList.add('hidden');
        notesGrid.classList.remove('hidden');
        notesGrid.innerHTML = '';

        filtered.forEach(note => {
            const card = document.createElement('div');
            card.className = "note-card bg-surface-container-low/70 hover:bg-surface-container-high/90 border border-outline-variant/30 hover:border-primary/50 rounded-2xl p-4 flex flex-col justify-between min-h-[190px] transition-all duration-200 cursor-pointer group shadow-sm hover:shadow-xl hover:-translate-y-1 relative overflow-hidden";
            card.dataset.noteId = note.id;

            const snippet = stripHTMLToPlaintext(note.content);
            const wordCount = snippet ? snippet.split(/\s+/).filter(Boolean).length : 0;

            card.innerHTML = `
                <div class="flex items-start justify-between gap-3 mb-2.5">
                    <div class="w-9 h-9 rounded-xl bg-primary-container/20 border border-primary-container/40 flex items-center justify-center text-primary shrink-0 group-hover:scale-105 transition-transform">
                        <span class="material-symbols-outlined text-[18px]">description</span>
                    </div>

                    <!-- Context Menu Trigger -->
                    <div class="relative context-menu-container">
                        <button type="button" class="context-btn p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/50 rounded-lg transition-colors" title="More options">
                            <span class="material-symbols-outlined text-[18px]">more_vert</span>
                        </button>

                        <!-- Context Menu Dropdown -->
                        <div class="context-dropdown hidden absolute right-0 top-8 w-44 bg-surface-container-high/95 backdrop-blur-xl border border-outline-variant/40 rounded-xl shadow-2xl py-1 z-30 text-xs font-label-md">
                            <button type="button" class="action-open w-full text-left px-3.5 py-2 flex items-center gap-2 text-on-surface hover:bg-surface-variant/60 transition-colors">
                                <span class="material-symbols-outlined text-[16px]">edit_note</span>
                                <span>Open in Editor</span>
                            </button>
                            <button type="button" class="action-duplicate w-full text-left px-3.5 py-2 flex items-center gap-2 text-on-surface hover:bg-surface-variant/60 transition-colors">
                                <span class="material-symbols-outlined text-[16px]">content_copy</span>
                                <span>Duplicate Note</span>
                            </button>
                            <button type="button" class="action-delete w-full text-left px-3.5 py-2 flex items-center gap-2 text-error hover:bg-error-container/20 transition-colors border-t border-outline-variant/20">
                                <span class="material-symbols-outlined text-[16px]">delete</span>
                                <span>Delete Note</span>
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Title & Excerpt -->
                <div class="flex-1 mb-3">
                    <h3 class="font-headline-md text-sm md:text-base font-semibold text-on-surface group-hover:text-primary transition-colors line-clamp-1 mb-1.5">
                        ${escapeHTML(note.title || 'Untitled Note')}
                    </h3>
                    <p class="text-xs text-on-surface-variant/80 line-clamp-3 leading-relaxed">
                        ${escapeHTML(snippet)}
                    </p>
                </div>

                <!-- Footer Metadata -->
                <div class="pt-3 border-t border-outline-variant/20 flex items-center justify-between text-[11px] font-code-sm text-on-surface-variant/60">
                    <span class="flex items-center gap-1">
                        <span class="material-symbols-outlined text-[13px]">schedule</span>
                        <span>${timeAgo(note.updatedAt || note.createdAt)}</span>
                    </span>
                    <span class="flex items-center gap-1 text-primary group-hover:translate-x-0.5 transition-transform">
                        <span>${wordCount} words</span>
                        <span class="material-symbols-outlined text-[14px]">arrow_forward</span>
                    </span>
                </div>
            `;

            // Card click navigates to notes.html
            card.addEventListener('click', (e) => {
                // Ignore if clicked on context menu
                if (e.target.closest('.context-menu-container')) return;
                openNoteInEditor(note.id);
            });

            // Context Menu Setup
            const contextBtn = card.querySelector('.context-btn');
            const dropdown = card.querySelector('.context-dropdown');
            const actionOpen = card.querySelector('.action-open');
            const actionDuplicate = card.querySelector('.action-duplicate');
            const actionDelete = card.querySelector('.action-delete');

            contextBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                // Close other open dropdowns
                document.querySelectorAll('.context-dropdown').forEach(d => {
                    if (d !== dropdown) d.classList.add('hidden');
                });
                dropdown.classList.toggle('hidden');
            });

            actionOpen.addEventListener('click', (e) => {
                e.stopPropagation();
                dropdown.classList.add('hidden');
                openNoteInEditor(note.id);
            });

            actionDuplicate.addEventListener('click', async (e) => {
                e.stopPropagation();
                dropdown.classList.add('hidden');
                await handleDuplicateNote(note.id);
            });

            actionDelete.addEventListener('click', (e) => {
                e.stopPropagation();
                dropdown.classList.add('hidden');
                promptDeleteNote(note.id, note.title);
            });

            notesGrid.appendChild(card);
        });
    }

    // Close context dropdowns on outside click
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.context-menu-container')) {
            document.querySelectorAll('.context-dropdown').forEach(d => d.classList.add('hidden'));
        }
    });

    // ----------------------------------------------------
    // 4. ACTION HANDLERS
    // ----------------------------------------------------
    function openNoteInEditor(noteId) {
        window.location.href = `notes.html?id=${encodeURIComponent(noteId)}&folderId=${encodeURIComponent(folderId)}`;
    }

    async function handleCreateNote() {
        if (!folderId) return;
        try {
            const newNote = await window.NotesService.createNote({
                title: 'Untitled Note',
                content: '<p></p>',
                folderId: folderId
            });
            openNoteInEditor(newNote.id);
        } catch (err) {
            console.error('StudyOS: Error creating note', err);
            if (window.StudyOSUI) {
                window.StudyOSUI.toast('Failed to create note. Please try again.', 'error');
            }
        }
    }

    async function handleDuplicateNote(noteId) {
        try {
            await window.NotesService.duplicateNote(noteId);
            if (window.StudyOSUI) {
                window.StudyOSUI.toast('Note duplicated successfully.', 'success');
            }
            await loadFolderNotes();
        } catch (err) {
            console.error('StudyOS: Error duplicating note', err);
            if (window.StudyOSUI) {
                window.StudyOSUI.toast('Failed to duplicate note.', 'error');
            }
        }
    }

    function promptDeleteNote(noteId, noteTitle) {
        notePendingDeleteId = noteId;
        if (deleteNoteTitleEl) {
            deleteNoteTitleEl.textContent = noteTitle || 'Untitled Note';
        }
        if (deleteModal) {
            deleteModal.classList.remove('hidden');
        }
    }

    async function confirmDeleteNote() {
        if (!notePendingDeleteId) return;
        try {
            await window.NotesService.deleteNote(notePendingDeleteId);
            notePendingDeleteId = null;
            if (deleteModal) deleteModal.classList.add('hidden');
            await loadFolderNotes();
        } catch (err) {
            console.error('StudyOS: Error deleting note', err);
            if (window.StudyOSUI) {
                window.StudyOSUI.toast('Failed to delete note.', 'error');
            }
        }
    }

    // ----------------------------------------------------
    // 5. EVENT LISTENERS
    // ----------------------------------------------------
    if (createNoteBtn) createNoteBtn.addEventListener('click', handleCreateNote);
    if (emptyCreateBtn) emptyCreateBtn.addEventListener('click', handleCreateNote);

    if (searchInput) {
        searchInput.addEventListener('input', () => {
            renderNotes();
        });
    }

    if (sortSelect) {
        sortSelect.addEventListener('change', () => {
            renderNotes();
        });
    }

    if (deleteModalCancel) {
        deleteModalCancel.addEventListener('click', () => {
            notePendingDeleteId = null;
            if (deleteModal) deleteModal.classList.add('hidden');
        });
    }

    if (deleteModalConfirm) {
        deleteModalConfirm.addEventListener('click', confirmDeleteNote);
    }

    // Launch initial load
    await loadFolderNotes();
});

