/**
 * StudyOS - Shared Folder Workspace Navigation Shell
 * 
 * Provides consistent top-level navigation across the folder workspace:
 * - AI Chat (folder.html)
 * - Notes (folder-notes.html - Active in Phase 2)
 * - Resources (folder-resources.html - Phase 3)
 * - Flashcards (Future design proposal)
 * - Quizzes (Future design proposal)
 * 
 * Features:
 * - Preserves folder ID across navigation
 * - Reuses existing session authentication
 * - Handles missing or invalid folder IDs safely without crashing
 * - Keeps unreleased workspace tabs visibly disabled with "Soon" badges
 */

(function () {
    'use strict';

    let lastRecordedFolderId = null;

    /**
     * Non-blocking telemetry to record folder access timestamp in MongoDB.
     * Guaranteed never to throw, block navigation, or disrupt workspace UI.
     */
    async function recordFolderAccess(folderId) {
        if (!folderId || lastRecordedFolderId === folderId) return;
        lastRecordedFolderId = folderId;

        try {
            await fetch(`/api/folders/${encodeURIComponent(folderId)}/access`, {
                method: 'POST',
                headers: { 'Accept': 'application/json' },
                credentials: 'same-origin'
            });
        } catch (err) {
            console.warn('StudyOS: Non-blocking error updating folder access timestamp:', err);
        }
    }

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

    function getInitials(name) {
        if (!name) return 'U';
        const parts = name.trim().split(/\s+/);
        if (parts.length >= 2) {
            return (parts[0][0] + parts[1][0]).toUpperCase();
        }
        return name.slice(0, 2).toUpperCase();
    }

    function detectActiveTab() {
        const path = window.location.pathname.toLowerCase();
        if (path.endsWith('folder-notes.html')) return 'notes';
        if (path.endsWith('folder-resources.html')) return 'resources';
        return 'chat';
    }

    async function initFolderNav() {
        const headerEl = document.getElementById('folder-workspace-header');
        if (!headerEl) return;

        const urlParams = new URLSearchParams(window.location.search);
        const folderId = urlParams.get('id');

        let currentUser = null;
        try {
            currentUser = JSON.parse(localStorage.getItem('currentUser'));
        } catch (e) {
            console.error('StudyOS: Error reading session', e);
        }

        // If no user session, auth.js handles redirect; return early
        if (!currentUser) return;

        let currentFolder = null;
        if (folderId) {
            try {
                const res = await fetch(`/api/folders/${encodeURIComponent(folderId)}`, {
                    headers: { 'Accept': 'application/json' },
                    credentials: 'same-origin'
                });
                if (res.ok) {
                    const data = await res.json();
                    currentFolder = data.folder || data;
                    window.currentWorkspaceFolder = currentFolder;
                    window.dispatchEvent(new CustomEvent('studyos:folder-loaded', { detail: currentFolder }));
                    recordFolderAccess(currentFolder.id);
                } else {
                    currentFolder = null;
                }
            } catch (e) {
                console.error('StudyOS: Error loading folder from backend', e);
                currentFolder = null;
            }
        }

        const activeTab = detectActiveTab();

        // ----------------------------------------------------
        // CASE 1: Valid Folder
        // ----------------------------------------------------
        if (currentFolder) {
            let pagePrefix = '';
            if (activeTab === 'notes') pagePrefix = 'Folder Notes — ';
            else if (activeTab === 'resources') pagePrefix = 'Folder Resources — ';

            document.title = `StudyOS — ${pagePrefix}${currentFolder.name} Workspace`;

            headerEl.className = "bg-surface/80 backdrop-blur-xl border-b border-outline-variant/30 shadow-[0_4px_25px_rgba(0,0,0,0.25)] flex justify-between items-center px-4 md:px-6 h-14 shrink-0 z-40";
            headerEl.innerHTML = `
                <!-- Left: Navigation & Breadcrumb -->
                <div class="flex items-center gap-3">
                    <a href="library.html"
                        class="text-on-surface-variant hover:text-primary transition-colors duration-200 active:scale-95 flex items-center gap-1.5 text-xs font-label-md px-2.5 py-1.5 rounded-lg hover:bg-surface-variant/40 group"
                        title="Return to Library">
                        <span class="material-symbols-outlined text-[18px] group-hover:-translate-x-0.5 transition-transform">arrow_back</span>
                        <span class="hidden sm:inline">Library</span>
                    </a>
                    <span class="text-outline-variant/50 hidden sm:inline">/</span>
                    <div class="flex items-center gap-2">
                        <div class="w-6 h-6 rounded-md bg-primary-container/20 border border-primary-container/40 flex items-center justify-center text-primary shrink-0">
                            <span class="material-symbols-outlined text-[15px]">folder_open</span>
                        </div>
                        <h1 id="folder-breadcrumb" class="font-headline-md text-sm md:text-base font-semibold text-on-surface truncate max-w-[160px] sm:max-w-[220px] md:max-w-[280px]">
                            ${escapeHTML(currentFolder.name)}
                        </h1>
                    </div>
                </div>

                <!-- Center: Shared Workspace Navigation Tabs -->
                <nav class="flex items-center gap-1 bg-surface-container-low/80 border border-outline-variant/30 p-1 rounded-xl shadow-inner">
                    <!-- AI Chat Tab -->
                    <a href="folder.html?id=${encodeURIComponent(folderId)}"
                        class="px-2.5 sm:px-3 py-1 text-xs font-label-md rounded-lg transition-all flex items-center gap-1.5 ${activeTab === 'chat' ? 'bg-primary-container/20 text-primary border border-primary-container/30 shadow-sm font-medium' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/40'}"
                        title="AI Chat Workspace">
                        <span class="material-symbols-outlined text-[14px]">smart_toy</span>
                        <span>AI Chat</span>
                    </a>

                    <!-- Notes Tab (Active in Phase 2) -->
                    <a href="folder-notes.html?id=${encodeURIComponent(folderId)}"
                        class="px-2.5 sm:px-3 py-1 text-xs font-label-md rounded-lg transition-all flex items-center gap-1.5 ${activeTab === 'notes' ? 'bg-primary-container/20 text-primary border border-primary-container/30 shadow-sm font-medium' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/40'}"
                        title="Folder Notes Workspace">
                        <span class="material-symbols-outlined text-[14px]">description</span>
                        <span>Notes</span>
                    </a>

                    <!-- Resources Tab (Active in Phase 3) -->
                    <a href="folder-resources.html?id=${encodeURIComponent(folderId)}"
                        class="px-2.5 sm:px-3 py-1 text-xs font-label-md rounded-lg transition-all flex items-center gap-1.5 ${activeTab === 'resources' ? 'bg-primary-container/20 text-primary border border-primary-container/30 shadow-sm font-medium' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/40'}"
                        title="Folder Resources Workspace">
                        <span class="material-symbols-outlined text-[14px]">folder_shared</span>
                        <span>Resources</span>
                    </a>

                    <!-- Flashcards Tab (Design proposal only) -->
                    <button type="button" disabled
                        class="hidden sm:flex px-2 sm:px-3 py-1 text-xs font-label-md rounded-lg text-on-surface-variant/40 cursor-not-allowed items-center gap-1.5 opacity-60"
                        title="Flashcards — Future proposal">
                        <span class="material-symbols-outlined text-[14px]">style</span>
                        <span class="hidden lg:inline">Flashcards</span>
                        <span class="text-[9px] px-1.5 py-0.2 rounded bg-surface-variant/50 text-on-surface-variant/60 uppercase font-mono tracking-wider">Soon</span>
                    </button>

                    <!-- Quizzes Tab (Design proposal only) -->
                    <button type="button" disabled
                        class="hidden sm:flex px-2 sm:px-3 py-1 text-xs font-label-md rounded-lg text-on-surface-variant/40 cursor-not-allowed items-center gap-1.5 opacity-60"
                        title="Quizzes — Future proposal">
                        <span class="material-symbols-outlined text-[14px]">quiz</span>
                        <span class="hidden lg:inline">Quizzes</span>
                        <span class="text-[9px] px-1.5 py-0.2 rounded bg-surface-variant/50 text-on-surface-variant/60 uppercase font-mono tracking-wider">Soon</span>
                    </button>
                </nav>

                <!-- Right: Dashboard Link & User Avatar -->
                <div class="flex items-center gap-2 md:gap-3">
                    <a href="dashboard.html"
                        class="p-2 text-on-surface-variant hover:text-primary transition-colors rounded-lg hover:bg-surface-variant/40 active:scale-95 flex items-center justify-center"
                        title="Return to Dashboard">
                        <span class="material-symbols-outlined text-[20px]">dashboard</span>
                    </a>
                    
                    <div class="w-8 h-8 rounded-full bg-primary-container/20 border border-primary-container/40 overflow-hidden flex items-center justify-center text-primary font-semibold text-xs ml-1 select-none"
                        title="${escapeHTML(currentUser?.name || 'User Account')}">
                        ${getInitials(currentUser?.name || 'User')}
                    </div>
                </div>
            `;
            return;
        }

        // ----------------------------------------------------
        // CASE 2: Missing or Invalid Folder ID
        // ----------------------------------------------------
        document.title = 'StudyOS — Folder Not Found';

        headerEl.className = "bg-surface/80 backdrop-blur-xl border-b border-error/30 shadow-[0_4px_25px_rgba(0,0,0,0.25)] flex justify-between items-center px-4 md:px-6 h-14 shrink-0 z-40";
        headerEl.innerHTML = `
            <div class="flex items-center gap-3">
                <a href="library.html"
                    class="text-on-surface-variant hover:text-primary transition-colors duration-200 active:scale-95 flex items-center gap-1.5 text-xs font-label-md px-2.5 py-1.5 rounded-lg hover:bg-surface-variant/40 group">
                    <span class="material-symbols-outlined text-[18px] group-hover:-translate-x-0.5 transition-transform">arrow_back</span>
                    <span>Library</span>
                </a>
                <span class="text-outline-variant/50">/</span>
                <div class="flex items-center gap-1.5 text-error text-xs font-label-md font-semibold">
                    <span class="material-symbols-outlined text-[18px]">error</span>
                    <span>Folder Not Found</span>
                </div>
            </div>

            <div class="flex items-center gap-2">
                <a href="library.html"
                    class="px-3 py-1.5 rounded-lg bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container transition-all text-xs font-label-md flex items-center gap-1.5 shadow-md">
                    <span class="material-symbols-outlined text-[16px]">folder</span>
                    <span>Go to Library</span>
                </a>
            </div>
        `;

        // Render non-destructive fallback banner over main content
        const mainEl = document.querySelector('main');
        if (mainEl) {
            const warningBanner = document.createElement('div');
            warningBanner.className = 'w-full max-w-xl mx-auto my-12 p-6 rounded-2xl bg-surface-container-high/90 border border-error/40 text-center shadow-2xl animate-in fade-in duration-200';
            warningBanner.innerHTML = `
                <div class="w-12 h-12 rounded-xl bg-error-container/30 border border-error/50 flex items-center justify-center text-error mx-auto mb-3">
                    <span class="material-symbols-outlined text-[28px]">folder_off</span>
                </div>
                <h2 class="font-headline-md text-base font-bold text-on-surface mb-2">Folder Not Found</h2>
                <p class="text-xs text-on-surface-variant leading-relaxed mb-5">
                    The requested folder does not exist or may have been deleted. Please choose an existing folder from your library.
                </p>
                <a href="library.html"
                    class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-on-primary hover:bg-primary-container transition-all text-xs font-label-md shadow-md">
                    <span class="material-symbols-outlined text-[16px]">arrow_back</span>
                    <span>Return to Library</span>
                </a>
            `;
            // Insert banner gracefully
            mainEl.innerHTML = '';
            mainEl.appendChild(warningBanner);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initFolderNav);
    } else {
        initFolderNav();
    }

    // Re-render folder navigation header when user is authenticated by server session
    window.addEventListener('studyos:authenticated', initFolderNav);
})();
