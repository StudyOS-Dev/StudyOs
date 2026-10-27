const addFolderButton = document.getElementById('add-folder-card');
const folderContainer = document.getElementById('folders-grid');

function getCurrentUser() {
    try {
        return JSON.parse(localStorage.getItem("currentUser"));
    } catch (_) {
        return null;
    }
}

function getFolders(){
    const user = getCurrentUser();
    if (!user || !user.email) return [];
    const allFolders = JSON.parse(localStorage.getItem('folders')) || {};
    const userFolders = allFolders[user.email] || [];
    return userFolders;
}

function saveFolders(updatedArray) {
    const user = getCurrentUser();
    if (!user || !user.email) return;
    const allFolders = JSON.parse(localStorage.getItem('folders')) || {};
    allFolders[user.email] = updatedArray;
    localStorage.setItem('folders', JSON.stringify(allFolders));
}

function renderFolders(searchTerm='') {
    if (!folderContainer) return;
    const folders = getFolders().filter(f =>
        f.name.toLowerCase().includes(searchTerm.toLowerCase())
    );
    folderContainer.querySelectorAll('.folder-card').forEach(el => el.remove());
    folders.forEach(folder => {
        const folderElement = document.createElement('div');
        folderElement.className = "folder-card bg-surface-container-high/80 rounded-2xl p-6 border border-outline-variant/40 flex flex-col justify-between min-h-[180px] cursor-pointer group transition-all duration-300 hover:-translate-y-1.5 hover:scale-[1.02] hover:shadow-[0_15px_40px_rgba(46,91,255,0.15)] hover:border-primary/50 relative overflow-hidden";
        folderElement.innerHTML = `
            <div class="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"></div>
            <div class="flex justify-between items-start mb-4 relative z-10">
                <div class="w-14 h-14 rounded-xl bg-[#1a2333] border border-outline-variant/30 flex items-center justify-center group-hover:bg-primary-container/20 group-hover:border-primary/30 transition-colors shadow-inner">
                    <span class="material-symbols-outlined text-secondary text-[28px]">folder</span>
                </div>
                <button class="text-on-surface-variant hover:text-on-surface p-1 rounded-md hover:bg-surface-variant/50 transition-colors more-options-btn" title="Delete Folder">
                    <span class="material-symbols-outlined text-[20px]">delete</span>
                </button>
            </div>
            <div class="relative z-10 mt-auto">
                <h4
                    class="font-headline-md text-headline-md text-on-surface mb-1 group-hover:text-primary-fixed transition-colors">
                    ${escapeHTML(folder.name)}
                </h4>
                <div class="flex justify-between items-center mt-3">
                    <span
                        class="px-2.5 py-1 bg-surface-variant/70 text-on-surface-variant rounded font-code-sm text-code-sm border border-outline-variant/20">${folder.itemCount || 0}
                            Items</span>
                    <span class="font-code-sm text-code-sm text-on-surface-variant/70 text-[11px]">Mod: ${timeAgo(folder.lastModified)}</span>
                </div>
            </div>
        `;
        folderElement.dataset.folderId = folder.id;
        folderElement.addEventListener('click', () => {
            window.location.href = 'folder.html?id=' + folder.id;
        });
        const moreBtn = folderElement.querySelector('.more-options-btn');
        moreBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const confirmed = confirm(`Delete "${folder.name}"? This cannot be undone.`);
            if (confirmed) {
                deleteFolder(folder.id);
            }
        });
        folderContainer.appendChild(folderElement);
    });
}

function escapeHTML(str) {
    if (!str || typeof str !== 'string') return '';
    return str.replace(/[&<>'"]/g, tag => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    }[tag] || tag));
}

function deleteFolder(folderId) {
    const userFolders = getFolders();
    const updatedFolders = userFolders.filter(f => f.id !== folderId);
    saveFolders(updatedFolders);
    renderFolders();
}

function timeAgo(date) {
    const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (seconds < 60) {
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
    else{
        return `More than a month ago`;
    }
}

if (addFolderButton) {
    addFolderButton.addEventListener('click', () => {
        const folderName = prompt('Enter folder name:')?.trim();
        if (folderName) {
            const newFolder = {
                id: crypto.randomUUID(),
                name: folderName,
                itemCount: 0,
                lastModified: new Date().toISOString()
            };
            const userFolders = getFolders();
            userFolders.push(newFolder);
            saveFolders(userFolders);
            renderFolders();
        }
    });
}

const searchInput = document.getElementById('folder-search');
if (searchInput) {
    searchInput.addEventListener('input', () => {
        renderFolders(searchInput.value);
    });
}

document.addEventListener('DOMContentLoaded', () => {
    renderFolders();
});

// Re-render when server session authentication completes
window.addEventListener('studyos:authenticated', () => {
    renderFolders();
});
