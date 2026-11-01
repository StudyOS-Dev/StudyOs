/**
 * StudyOS - Library Folder Controller
 *
 * Communicates exclusively with the /api/folders REST backend.
 * MongoDB is the single source of truth for all folder records.
 */

const addFolderButton = document.getElementById('add-folder-card');
const folderContainer = document.getElementById('folders-grid');
const searchInput = document.getElementById('folder-search');

let userFolders = [];
let isLoading = false;
let isSubmitting = false;
let loadError = null;

function escapeHTML(str) {
    if (!str || typeof str !== 'string') return '';
    return str.replace(/[&<>'"]/g, tag => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    }[tag] || tag));
}

function timeAgo(dateInput) {
    if (!dateInput) return "just now";
    const date = new Date(dateInput);
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (isNaN(seconds) || seconds < 60) {
        return "just now";
    }
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) {
        return `${minutes} minute${minutes !== 1 ? "s" : ""} ago`;
    }
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
        return `${hours} hour${hours !== 1 ? "s" : ""} ago`;
    }
    const days = Math.floor(hours / 24);
    if (days < 30) {
        return `${days} day${days !== 1 ? "s" : ""} ago`;
    }
    return date.toLocaleDateString();
}

/**
 * Fetch all folders owned by the authenticated user from MongoDB
 */
async function loadFolders() {
    isLoading = true;
    loadError = null;
    renderFolders(searchInput ? searchInput.value : '');

    try {
        const res = await fetch('/api/folders', {
            method: 'GET',
            headers: { 'Accept': 'application/json' },
            credentials: 'same-origin'
        });

        if (res.status === 401) {
            // Handled by auth guard
            return;
        }

        if (!res.ok) {
            let errMsg = 'Failed to load folders from server.';
            try {
                const data = await res.json();
                if (data && data.message) errMsg = data.message;
            } catch (_) {}
            throw new Error(errMsg);
        }

        const data = await res.json();
        userFolders = Array.isArray(data.folders) ? data.folders : [];
    } catch (err) {
        console.error('StudyOS Library: Error loading folders:', err);
        loadError = err.message || 'Unable to connect to folder backend.';
    } finally {
        isLoading = false;
        renderFolders(searchInput ? searchInput.value : '');
    }
}

/**
 * Create a new folder on the backend
 */
async function createFolder(folderName) {
    if (isSubmitting) return;

    const trimmed = (folderName || '').trim();
    if (!trimmed) {
        if (window.StudyOSUI) window.StudyOSUI.toast('Please enter a folder name.', 'warning');
        return;
    }
    if (trimmed.length > 100) {
        if (window.StudyOSUI) window.StudyOSUI.toast('Folder name cannot exceed 100 characters.', 'warning');
        return;
    }

    isSubmitting = true;
    try {
        const res = await fetch('/api/folders', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            credentials: 'same-origin',
            body: JSON.stringify({ name: trimmed })
        });

        const data = await res.json();

        if (!res.ok) {
            const msg = data.message || 'Server error.';
            if (window.StudyOSUI) window.StudyOSUI.toast(`Could not create folder: ${msg}`, 'error');
            return;
        }

        const newFolder = data.folder || data;
        userFolders.unshift(newFolder);
        renderFolders(searchInput ? searchInput.value : '');
        if (window.StudyOSUI) {
            window.StudyOSUI.toast(`Folder "${trimmed}" created!`, 'success');
        }
    } catch (err) {
        console.error('StudyOS Library: Error creating folder:', err);
        if (window.StudyOSUI) window.StudyOSUI.toast('Network error: Unable to create folder. Please try again.', 'error');
    } finally {
        isSubmitting = false;
    }
}

/**
 * Rename an existing folder on the backend
 */
async function renameFolder(folder) {
    if (isSubmitting || !folder || !folder.id) return;

    let newName;
    if (window.StudyOSUI) {
        newName = await window.StudyOSUI.prompt({
            title: 'Rename Folder',
            message: 'Enter a new title for this folder.',
            label: 'Folder Name',
            defaultValue: folder.name,
            confirmText: 'Save',
            icon: 'edit'
        });
    }
    if (newName === null || newName === undefined) return; // User cancelled

    const trimmed = newName.trim();
    if (!trimmed) {
        if (window.StudyOSUI) window.StudyOSUI.toast('Folder name cannot be empty.', 'warning');
        return;
    }
    if (trimmed === folder.name) return; // Unchanged
    if (trimmed.length > 100) {
        if (window.StudyOSUI) window.StudyOSUI.toast('Folder name cannot exceed 100 characters.', 'warning');
        return;
    }

    isSubmitting = true;
    try {
        const res = await fetch('/api/folders/' + encodeURIComponent(folder.id), {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            credentials: 'same-origin',
            body: JSON.stringify({ name: trimmed })
        });

        const data = await res.json();

        if (!res.ok) {
            const msg = data.message || 'Server error.';
            if (window.StudyOSUI) window.StudyOSUI.toast(`Could not rename folder: ${msg}`, 'error');
            return;
        }

        const updated = data.folder || data;
        const index = userFolders.findIndex(f => f.id === folder.id);
        if (index !== -1) {
            userFolders[index] = { ...userFolders[index], ...updated, name: trimmed };
        }
        renderFolders(searchInput ? searchInput.value : '');
        if (window.StudyOSUI) {
            window.StudyOSUI.toast('Folder renamed successfully.', 'success');
        }
    } catch (err) {
        console.error('StudyOS Library: Error renaming folder:', err);
        if (window.StudyOSUI) window.StudyOSUI.toast('Network error: Unable to rename folder.', 'error');
    } finally {
        isSubmitting = false;
    }
}

/**
 * Delete a folder on the backend
 */
async function deleteFolder(folder) {
    if (isSubmitting || !folder || !folder.id) return;

    let confirmed;
    if (window.StudyOSUI) {
        confirmed = await window.StudyOSUI.confirm({
            title: 'Delete Folder?',
            message: `Are you sure you want to delete "${folder.name}"? This action cannot be undone.`,
            confirmText: 'Delete Folder',
            cancelText: 'Cancel',
            isDestructive: true,
            icon: 'delete'
        });
    }
    if (!confirmed) return;

    isSubmitting = true;
    try {
        const res = await fetch('/api/folders/' + encodeURIComponent(folder.id), {
            method: 'DELETE',
            headers: { 'Accept': 'application/json' },
            credentials: 'same-origin'
        });

        const data = await res.json();

        if (!res.ok) {
            const msg = data.message || 'Server error.';
            if (window.StudyOSUI) window.StudyOSUI.toast(`Could not delete folder: ${msg}`, 'error');
            return;
        }

        userFolders = userFolders.filter(f => f.id !== folder.id);
        renderFolders(searchInput ? searchInput.value : '');
        if (window.StudyOSUI) {
            window.StudyOSUI.toast(`Folder "${folder.name}" deleted.`, 'info');
        }
    } catch (err) {
        console.error('StudyOS Library: Error deleting folder:', err);
        if (window.StudyOSUI) window.StudyOSUI.toast('Network error: Unable to delete folder.', 'error');
    } finally {
        isSubmitting = false;
    }
}

/**
 * Render folder cards into the library grid
 */
function renderFolders(searchTerm = '') {
    if (!folderContainer) return;

    // Remove existing rendered dynamic elements (cards, loaders, error banners)
    folderContainer.querySelectorAll('.folder-card, .folder-status-msg').forEach(el => el.remove());

    // 1. Show Loading Indicator
    if (isLoading) {
        const loadingEl = document.createElement('div');
        loadingEl.className = "folder-status-msg col-span-full py-12 flex flex-col items-center justify-center text-on-surface-variant";
        loadingEl.innerHTML = `
            <div class="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mb-3"></div>
            <p class="text-xs font-label-md">Loading folders from MongoDB...</p>
        `;
        folderContainer.appendChild(loadingEl);
        return;
    }

    // 2. Show Error Banner if load failed
    if (loadError) {
        const errorEl = document.createElement('div');
        errorEl.className = "folder-status-msg col-span-full p-6 rounded-2xl bg-error-container/20 border border-error/40 text-center";
        errorEl.innerHTML = `
            <span class="material-symbols-outlined text-error text-[28px] mb-2">cloud_off</span>
            <p class="text-xs text-error font-semibold mb-3">${escapeHTML(loadError)}</p>
            <button id="retry-load-folders-btn" type="button" class="px-3 py-1.5 rounded-lg bg-surface-variant hover:bg-surface-variant/80 text-on-surface text-xs font-label-md transition-colors">
                Retry Loading
            </button>
        `;
        folderContainer.appendChild(errorEl);
        const retryBtn = errorEl.querySelector('#retry-load-folders-btn');
        if (retryBtn) retryBtn.addEventListener('click', loadFolders);
        return;
    }

    // 3. Filter folders by search query
    const filtered = userFolders.filter(f =>
        (f.name || '').toLowerCase().includes((searchTerm || '').toLowerCase())
    );

    // 4. Render folder cards
    filtered.forEach(folder => {
        const folderElement = document.createElement('div');
        folderElement.className = "folder-card bg-surface-container-high/80 rounded-2xl p-6 border border-outline-variant/40 flex flex-col justify-between min-h-[180px] cursor-pointer group transition-all duration-300 hover:-translate-y-1.5 hover:scale-[1.02] hover:shadow-[0_15px_40px_rgba(46,91,255,0.15)] hover:border-primary/50 relative overflow-hidden";
        folderElement.dataset.folderId = folder.id;

        const timeDisplay = timeAgo(folder.updatedAt || folder.createdAt);

        folderElement.innerHTML = `
            <div class="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"></div>
            <div class="flex justify-between items-start mb-4 relative z-10">
                <div class="w-14 h-14 rounded-xl bg-[#1a2333] border border-outline-variant/30 flex items-center justify-center group-hover:bg-primary-container/20 group-hover:border-primary/30 transition-colors shadow-inner">
                    <span class="material-symbols-outlined text-secondary text-[28px]">folder</span>
                </div>
                <div class="flex items-center gap-1">
                    <button type="button" class="text-on-surface-variant hover:text-primary p-1.5 rounded-md hover:bg-surface-variant/50 transition-colors rename-folder-btn" title="Rename Folder">
                        <span class="material-symbols-outlined text-[18px]">edit</span>
                    </button>
                    <button type="button" class="text-on-surface-variant hover:text-error p-1.5 rounded-md hover:bg-surface-variant/50 transition-colors delete-folder-btn" title="Delete Folder">
                        <span class="material-symbols-outlined text-[18px]">delete</span>
                    </button>
                </div>
            </div>
            <div class="relative z-10 mt-auto">
                <h4 class="font-headline-md text-headline-md text-on-surface mb-1 group-hover:text-primary-fixed transition-colors truncate" title="${escapeHTML(folder.name)}">
                    ${escapeHTML(folder.name)}
                </h4>
                <div class="flex justify-between items-center mt-3">
                    <span class="px-2.5 py-1 bg-surface-variant/70 text-on-surface-variant rounded font-code-sm text-code-sm border border-outline-variant/20">
                        ${folder.itemCount || 0} Items
                    </span>
                    <span class="font-code-sm text-code-sm text-on-surface-variant/70 text-[11px]">Mod: ${timeDisplay}</span>
                </div>
            </div>
        `;

        // Card navigation click: opens folder workspace with persistent MongoDB ID
        folderElement.addEventListener('click', () => {
            window.location.href = 'folder.html?id=' + encodeURIComponent(folder.id);
        });

        // Rename button click
        const renameBtn = folderElement.querySelector('.rename-folder-btn');
        if (renameBtn) {
            renameBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                renameFolder(folder);
            });
        }

        // Delete button click
        const deleteBtn = folderElement.querySelector('.delete-folder-btn');
        if (deleteBtn) {
            deleteBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                deleteFolder(folder);
            });
        }

        folderContainer.appendChild(folderElement);
    });

    // 5. Empty search results indicator
    if (filtered.length === 0 && userFolders.length > 0 && searchTerm) {
        const emptySearch = document.createElement('div');
        emptySearch.className = "folder-status-msg col-span-full py-8 text-center text-xs text-on-surface-variant";
        emptySearch.textContent = `No folders matching "${searchTerm}".`;
        folderContainer.appendChild(emptySearch);
    }
}

// Attach Add Folder trigger
if (addFolderButton) {
    addFolderButton.addEventListener('click', async () => {
        if (!window.StudyOSUI) return;
        const folderName = await window.StudyOSUI.prompt({
            title: 'New Folder',
            message: 'Organize your notes, resources, and chats in one place.',
            label: 'Folder Name',
            placeholder: 'e.g. Calculus III, Neurobiology...',
            confirmText: 'Create Folder',
            icon: 'create_new_folder'
        });

        if (folderName && folderName.trim()) {
            await createFolder(folderName.trim());
        }
    });
}

// Attach Search input listener
if (searchInput) {
    searchInput.addEventListener('input', () => {
        renderFolders(searchInput.value);
    });
}

// Initial load on DOM ready
document.addEventListener('DOMContentLoaded', () => {
    loadFolders();
});

// Reload when authentication session is confirmed
window.addEventListener('studyos:authenticated', () => {
    loadFolders();
});
