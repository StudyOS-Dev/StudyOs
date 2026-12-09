/**
 * StudyOS - Folder Resources Controller
 * 
 * Manages the client-side Resources workspace:
 * - Scoped IndexedDB persistence via window.ResourcesService
 * - Drag-and-drop file upload with 25MB limit validation
 * - Dynamic filtering (All, PDF, Images, Text/MD) & sorting (Recent, Name, Size)
 * - Rich previews for PDF, Images, and Text/Markdown
 * - One-click downloads and confirmation modal for deletions
 */

document.addEventListener('DOMContentLoaded', async () => {
    'use strict';

    // ----------------------------------------------------
    // 1. STATE & DOM REFERENCES
    // ----------------------------------------------------
    const urlParams = new URLSearchParams(window.location.search);
    const folderId = urlParams.get('id');

    // Controls & inputs
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('file-input');
    const uploadBtn = document.getElementById('upload-btn');
    const emptyUploadBtn = document.getElementById('empty-upload-btn');
    const searchInput = document.getElementById('search-resources-input');
    const filterSelect = document.getElementById('filter-type-select');
    const sortSelect = document.getElementById('sort-resources-select');

    // Layout containers
    const resourcesLoading = document.getElementById('resources-loading');
    const resourcesEmpty = document.getElementById('resources-empty');
    const resourcesGrid = document.getElementById('resources-grid');
    const resourcesCountBadge = document.getElementById('resources-count-badge');
    const errorBanner = document.getElementById('resources-error-banner');
    const errorBannerMessage = document.getElementById('error-banner-message');
    const errorBannerClose = document.getElementById('error-banner-close');
    const toastContainer = document.getElementById('toast-container');

    // Preview Modal
    const previewModal = document.getElementById('preview-modal');
    const previewFileName = document.getElementById('preview-file-name');
    const previewFileMeta = document.getElementById('preview-file-meta');
    const previewFileIcon = document.getElementById('preview-file-icon');
    const previewViewport = document.getElementById('preview-viewport');
    const previewModalClose = document.getElementById('preview-modal-close');
    const previewDownloadBtn = document.getElementById('preview-download-btn');

    // Delete Modal
    const deleteModal = document.getElementById('delete-modal');
    const deleteResourceTitle = document.getElementById('delete-resource-title');
    const deleteModalCancel = document.getElementById('delete-modal-cancel');
    const deleteModalConfirm = document.getElementById('delete-modal-confirm');

    // State variables
    let allResources = [];
    let pendingDeleteId = null;
    let activePreviewResource = null;
    let previewObjectUrl = null;
    const thumbnailUrls = [];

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
        if (!dateInput) return 'recently';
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

    function showToast(message, type = 'info', duration = 3500) {
        if (!toastContainer) return;

        const toast = document.createElement('div');
        toast.className = `px-4 py-2.5 rounded-xl text-xs flex items-center gap-2 shadow-2xl backdrop-blur-xl border transition-all duration-300 pointer-events-auto transform translate-y-4 opacity-0 ${
            type === 'error'
                ? 'bg-error-container/90 border-error/50 text-on-error-container'
                : 'bg-surface-container-high/95 border-primary/40 text-on-surface'
        }`;

        const iconName = type === 'error' ? 'error' : 'check_circle';
        const iconColor = type === 'error' ? 'text-error' : 'text-primary';

        toast.innerHTML = `
            <span class="material-symbols-outlined text-[18px] ${iconColor}">${iconName}</span>
            <span>${escapeHTML(message)}</span>
        `;

        toastContainer.appendChild(toast);

        // Animate in
        requestAnimationFrame(() => {
            toast.classList.remove('translate-y-4', 'opacity-0');
        });

        setTimeout(() => {
            toast.classList.add('translate-y-4', 'opacity-0');
            setTimeout(() => {
                if (toast.parentElement) toast.parentElement.removeChild(toast);
            }, 300);
        }, duration);
    }

    function showErrorBanner(message) {
        if (errorBanner && errorBannerMessage) {
            errorBannerMessage.textContent = message;
            errorBanner.classList.remove('hidden');
        }
    }

    function hideErrorBanner() {
        if (errorBanner) {
            errorBanner.classList.add('hidden');
        }
    }

    function cleanupThumbnailUrls() {
        while (thumbnailUrls.length > 0) {
            const url = thumbnailUrls.pop();
            URL.revokeObjectURL(url);
        }
    }

    // ----------------------------------------------------
    // 3. DATA LOADING & RENDERING
    // ----------------------------------------------------
    async function loadResources() {
        if (!folderId) {
            resourcesLoading.classList.add('hidden');
            resourcesEmpty.classList.remove('hidden');
            if (resourcesCountBadge) resourcesCountBadge.textContent = '0 Files';
            return;
        }

        if (!window.ResourcesService) {
            resourcesLoading.classList.add('hidden');
            showErrorBanner('Resources service is not available. Please refresh the page.');
            return;
        }

        try {
            resourcesLoading.classList.remove('hidden');
            resourcesGrid.classList.add('hidden');
            resourcesEmpty.classList.add('hidden');

            allResources = await window.ResourcesService.getResourcesByFolder(folderId);
            renderResources();
        } catch (err) {
            console.error('StudyOS: Failed to load resources', err);
            showErrorBanner(err.message || 'Failed to access browser storage.');
            resourcesLoading.classList.add('hidden');
        } finally {
            resourcesLoading.classList.add('hidden');
        }
    }

    function renderResources() {
        cleanupThumbnailUrls();

        const query = searchInput ? searchInput.value.trim().toLowerCase() : '';
        const selectedFilter = filterSelect ? filterSelect.value : 'all';
        const selectedSort = sortSelect ? sortSelect.value : 'recent';

        // 1. Filter
        let filtered = allResources.filter(res => {
            // Text search match
            const nameMatch = (res.name || '').toLowerCase().includes(query);
            if (!nameMatch) return false;

            // Category filter
            if (selectedFilter === 'all') return true;
            const category = window.ResourcesService.getFileCategory(res.type, res.name);
            if (selectedFilter === 'pdf') return category === 'pdf';
            if (selectedFilter === 'image') return category === 'image';
            if (selectedFilter === 'presentation') return category === 'presentation';
            if (selectedFilter === 'text') return category === 'text' || category === 'markdown';
            return true;
        });

        // 2. Sort
        filtered.sort((a, b) => {
            if (selectedSort === 'name') {
                return (a.name || '').localeCompare(b.name || '');
            } else if (selectedSort === 'size') {
                return (b.size || 0) - (a.size || 0);
            } else if (selectedSort === 'oldest') {
                return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
            } else {
                // 'recent' by default
                return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
            }
        });

        // 3. Update total badge
        if (resourcesCountBadge) {
            const totalBytes = allResources.reduce((acc, r) => acc + (r.size || 0), 0);
            const sizeStr = window.ResourcesService.formatFileSize(totalBytes);
            resourcesCountBadge.textContent = `${allResources.length} File${allResources.length !== 1 ? 's' : ''} (${sizeStr})`;
        }

        // 4. Render empty state or cards grid
        if (filtered.length === 0) {
            resourcesGrid.classList.add('hidden');
            resourcesEmpty.classList.remove('hidden');

            const emptyTitle = resourcesEmpty.querySelector('h3');
            const emptyDesc = resourcesEmpty.querySelector('p');
            if (allResources.length > 0 && query) {
                if (emptyTitle) emptyTitle.textContent = 'No matching resources';
                if (emptyDesc) emptyDesc.textContent = `No files found matching "${query}". Try refining your search or filter.`;
            } else {
                if (emptyTitle) emptyTitle.textContent = 'No resources yet';
                if (emptyDesc) emptyDesc.textContent = 'Upload PDFs, diagrams, lecture slides, or study guides to keep all your materials organized in one place.';
            }
            return;
        }

        resourcesEmpty.classList.add('hidden');
        resourcesGrid.classList.remove('hidden');
        resourcesGrid.innerHTML = '';

        filtered.forEach(res => {
            const card = createResourceCard(res);
            resourcesGrid.appendChild(card);
        });
    }

    function createResourceCard(resource) {
        const category = window.ResourcesService.getFileCategory(resource.type, resource.name);
        const formattedSize = window.ResourcesService.formatFileSize(resource.size);
        const uploadTime = timeAgo(resource.createdAt);

        const card = document.createElement('div');
        card.className = "resource-card bg-surface-container-low/70 hover:bg-surface-container-high/90 border border-outline-variant/30 hover:border-primary/50 rounded-2xl overflow-hidden flex flex-col justify-between transition-all duration-200 cursor-pointer group shadow-sm hover:shadow-xl hover:-translate-y-1";
        card.dataset.resourceId = resource.id;

        // Generate top preview element
        let previewHtml = '';
        if (category === 'image') {
            try {
                const imgSrc = resource.blob
                    ? URL.createObjectURL(resource.blob)
                    : (resource.previewUrl || (window.ResourcesService.getPreviewUrl ? window.ResourcesService.getPreviewUrl(resource.id) : `/api/resources/${resource.id}/preview`));
                if (resource.blob) {
                    thumbnailUrls.push(imgSrc);
                }
                previewHtml = `
                    <div class="h-32 w-full bg-surface-container-lowest/80 relative overflow-hidden flex items-center justify-center">
                        <img src="${imgSrc}" alt="${escapeHTML(resource.name)}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" loading="lazy">
                        <div class="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/60 backdrop-blur-sm text-[10px] font-mono text-white/90 uppercase">
                            IMG
                        </div>
                    </div>
                `;
            } catch (e) {
                previewHtml = renderIconHeader('image', 'image', 'bg-primary-container/10 text-primary');
            }
        } else if (category === 'pdf') {
            previewHtml = renderIconHeader('picture_as_pdf', 'PDF', 'bg-error-container/20 text-error');
        } else if (category === 'presentation') {
            const ext = (resource.name || '').split('.').pop().toUpperCase();
            const badgeLabel = ['PPT', 'PPTX', 'PPSX'].includes(ext) ? ext : 'SLIDES';
            previewHtml = renderIconHeader('slideshow', badgeLabel, 'bg-amber-500/20 text-amber-400');
        } else if (category === 'markdown') {
            previewHtml = renderIconHeader('article', 'MD', 'bg-tertiary-fixed/20 text-tertiary');
        } else {
            previewHtml = renderIconHeader('description', 'TXT', 'bg-surface-container-highest text-on-surface-variant');
        }

        card.innerHTML = `
            ${previewHtml}

            <!-- Card Body -->
            <div class="p-4 flex-1 flex flex-col justify-between">
                <div class="mb-3">
                    <div class="flex items-start justify-between gap-2 mb-1">
                        <h4 class="font-headline-md text-sm font-semibold text-on-surface group-hover:text-primary transition-colors line-clamp-1 break-all" title="${escapeHTML(resource.name)}">
                            ${escapeHTML(resource.name)}
                        </h4>
                    </div>
                    <div class="flex items-center gap-2 text-[11px] font-code-sm text-on-surface-variant/70">
                        <span>${formattedSize}</span>
                        <span>•</span>
                        <span>${uploadTime}</span>
                    </div>
                </div>

                <!-- Footer Quick Actions -->
                <div class="pt-3 border-t border-outline-variant/20 flex items-center justify-between text-on-surface-variant">
                    <button type="button" class="btn-preview flex items-center gap-1 text-xs hover:text-primary transition-colors py-1 px-2 rounded-lg hover:bg-surface-variant/40" title="Preview file">
                        <span class="material-symbols-outlined text-[16px]">visibility</span>
                        <span>Preview</span>
                    </button>

                    <div class="flex items-center gap-1">
                        <button type="button" class="btn-download p-1.5 rounded-lg hover:text-on-surface hover:bg-surface-variant/50 transition-colors" title="Download">
                            <span class="material-symbols-outlined text-[16px]">download</span>
                        </button>
                        <button type="button" class="btn-delete p-1.5 rounded-lg hover:text-error hover:bg-error-container/20 transition-colors" title="Delete">
                            <span class="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                    </div>
                </div>
            </div>
        `;

        // Card events
        card.addEventListener('click', (e) => {
            if (e.target.closest('.btn-download') || e.target.closest('.btn-delete')) return;
            openPreviewModal(resource);
        });

        const previewBtn = card.querySelector('.btn-preview');
        if (previewBtn) {
            previewBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                openPreviewModal(resource);
            });
        }

        const downloadBtn = card.querySelector('.btn-download');
        if (downloadBtn) {
            downloadBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                window.ResourcesService.downloadResource(resource);
            });
        }

        const deleteBtn = card.querySelector('.btn-delete');
        if (deleteBtn) {
            deleteBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                promptDeleteModal(resource);
            });
        }

        return card;
    }

    function renderIconHeader(iconName, badgeLabel, colorClass) {
        return `
            <div class="h-28 w-full bg-surface-container-lowest/60 flex items-center justify-center relative border-b border-outline-variant/20">
                <div class="w-12 h-12 rounded-xl ${colorClass} flex items-center justify-center">
                    <span class="material-symbols-outlined text-[28px]">${iconName}</span>
                </div>
                <div class="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-surface-container-high/90 border border-outline-variant/30 text-[10px] font-mono text-on-surface-variant uppercase">
                    ${badgeLabel}
                </div>
            </div>
        `;
    }

    // ----------------------------------------------------
    // 4. UPLOAD & DRAG-AND-DROP HANDLING
    // ----------------------------------------------------
    async function handleFilesUpload(filesList) {
        if (!folderId) {
            showToast('No active folder selected.', 'error');
            return;
        }

        if (!filesList || filesList.length === 0) return;

        let successCount = 0;
        let errorCount = 0;

        for (let i = 0; i < filesList.length; i++) {
            const file = filesList[i];
            const validation = window.ResourcesService.validateFile(file);

            if (!validation.valid) {
                showToast(validation.error, 'error', 4500);
                errorCount++;
                continue;
            }

            try {
                await window.ResourcesService.saveResource(folderId, file);
                successCount++;
            } catch (err) {
                console.error('StudyOS: Error saving file', file.name, err);
                showToast(`Failed to upload "${file.name}": ${err.message}`, 'error', 5000);
                errorCount++;
            }
        }

        if (successCount > 0) {
            showToast(`Successfully uploaded ${successCount} resource${successCount > 1 ? 's' : ''}!`);
            await loadResources();
        }

        // Reset file input so re-uploading identical file triggers change
        if (fileInput) fileInput.value = '';
    }

    function setupDropzoneEvents() {
        if (!dropzone) return;

        // Click on dropzone opens native file picker
        dropzone.addEventListener('click', () => {
            if (fileInput) fileInput.click();
        });

        // Drag and drop events
        ['dragenter', 'dragover'].forEach(eventName => {
            dropzone.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
                dropzone.classList.add('dropzone-active');
            });
        });

        ['dragleave', 'dragend'].forEach(eventName => {
            dropzone.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
                dropzone.classList.remove('dropzone-active');
            });
        });

        dropzone.addEventListener('drop', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropzone.classList.remove('dropzone-active');

            const droppedFiles = e.dataTransfer?.files;
            if (droppedFiles && droppedFiles.length > 0) {
                await handleFilesUpload(droppedFiles);
            }
        });
    }

    // ----------------------------------------------------
    // 5. PREVIEW MODAL HANDLING
    // ----------------------------------------------------
    async function openPreviewModal(resource) {
        if (!resource || !previewModal) return;

        activePreviewResource = resource;
        previewFileName.textContent = resource.name || 'Untitled Resource';
        const formattedSize = window.ResourcesService.formatFileSize(resource.size);
        previewFileMeta.textContent = `${resource.type || 'Document'} • ${formattedSize} • Uploaded ${timeAgo(resource.createdAt)}`;

        const category = window.ResourcesService.getFileCategory(resource.type, resource.name);

        if (category === 'pdf') {
            previewFileIcon.textContent = 'picture_as_pdf';
        } else if (category === 'image') {
            previewFileIcon.textContent = 'image';
        } else if (category === 'presentation') {
            previewFileIcon.textContent = 'slideshow';
        } else if (category === 'markdown') {
            previewFileIcon.textContent = 'article';
        } else {
            previewFileIcon.textContent = 'description';
        }

        // Clear previous preview
        if (previewObjectUrl) {
            URL.revokeObjectURL(previewObjectUrl);
            previewObjectUrl = null;
        }
        previewViewport.innerHTML = '';

        // Generate content based on file category
        if (category === 'image') {
            const imgSrc = resource.blob
                ? URL.createObjectURL(resource.blob)
                : (resource.previewUrl || (window.ResourcesService.getPreviewUrl ? window.ResourcesService.getPreviewUrl(resource.id) : `/api/resources/${resource.id}/preview`));
            if (resource.blob) {
                previewObjectUrl = imgSrc;
            }
            previewViewport.innerHTML = `
                <div class="max-h-[70vh] flex items-center justify-center p-2">
                    <img src="${imgSrc}" alt="${escapeHTML(resource.name)}" class="max-h-[68vh] max-w-full rounded-xl object-contain shadow-xl">
                </div>
            `;
        } else if (category === 'pdf') {
            const pdfSrc = resource.blob
                ? URL.createObjectURL(resource.blob)
                : (resource.previewUrl || (window.ResourcesService.getPreviewUrl ? window.ResourcesService.getPreviewUrl(resource.id) : `/api/resources/${resource.id}/preview`));
            if (resource.blob) {
                previewObjectUrl = pdfSrc;
            }
            previewViewport.innerHTML = `
                <div class="w-full h-[65vh] flex flex-col">
                    <iframe src="${pdfSrc}#toolbar=1" class="w-full flex-1 rounded-xl border border-outline-variant/30 bg-white"></iframe>
                    <div class="mt-2 text-center">
                        <a href="${pdfSrc}" target="_blank" rel="noopener noreferrer" class="text-xs text-primary hover:underline inline-flex items-center gap-1 font-label-md">
                            <span class="material-symbols-outlined text-[14px]">open_in_new</span>
                            <span>Open PDF in separate tab</span>
                        </a>
                    </div>
                </div>
            `;
        } else if (category === 'text' || category === 'markdown') {
            try {
                let textContent = '';
                if (resource.blob) {
                    textContent = await resource.blob.text();
                } else {
                    const previewUrl = resource.previewUrl || (window.ResourcesService.getPreviewUrl ? window.ResourcesService.getPreviewUrl(resource.id) : `/api/resources/${resource.id}/preview`);
                    const res = await fetch(previewUrl, { credentials: 'same-origin' });
                    if (!res.ok) {
                        throw new Error('Failed to load text preview');
                    }
                    textContent = await res.text();
                }
                previewViewport.innerHTML = `
                    <div class="w-full h-[60vh] flex flex-col">
                        <pre class="flex-1 w-full p-4 rounded-xl bg-surface-container-lowest/90 border border-outline-variant/20 overflow-auto font-mono text-xs text-on-surface leading-relaxed whitespace-pre-wrap select-text">${escapeHTML(textContent)}</pre>
                    </div>
                `;
            } catch (err) {
                previewViewport.innerHTML = `
                    <div class="text-center p-6 text-on-surface-variant">
                        <p class="text-xs">Unable to parse text file preview.</p>
                    </div>
                `;
            }
        } else if (category === 'presentation') {
            const ext = (resource.name || '').split('.').pop().toUpperCase();
            previewViewport.innerHTML = `
                <div class="text-center p-8 text-on-surface-variant flex flex-col items-center justify-center my-auto min-h-[40vh]">
                    <div class="w-16 h-16 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mb-4 shadow-lg border border-amber-500/30">
                        <span class="material-symbols-outlined text-[36px]">slideshow</span>
                    </div>
                    <h4 class="font-headline-md text-base font-semibold text-on-surface mb-1.5 break-all max-w-md">
                        ${escapeHTML(resource.name)}
                    </h4>
                    <p class="text-xs text-on-surface-variant max-w-sm mb-4 leading-relaxed">
                        In-browser presentation preview is not currently supported for ${escapeHTML(ext)} files. Download this presentation to view or edit it in Microsoft PowerPoint, Apple Keynote, or Google Slides.
                    </p>
                    <button id="preview-presentation-download-btn" type="button" class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold shadow-lg hover:shadow-primary/30 hover:bg-primary/90 transition-all cursor-pointer">
                        <span class="material-symbols-outlined text-[16px]">download</span>
                        <span>Download Presentation</span>
                    </button>
                </div>
            `;
            const presDownloadBtn = document.getElementById('preview-presentation-download-btn');
            if (presDownloadBtn) {
                presDownloadBtn.addEventListener('click', () => {
                    window.ResourcesService.downloadResource(resource);
                });
            }
        } else {
            previewViewport.innerHTML = `
                <div class="text-center p-8 text-on-surface-variant">
                    <span class="material-symbols-outlined text-4xl text-outline mb-2">draft</span>
                    <p class="text-xs">Direct preview is not available for this file type.</p>
                    <button id="preview-download-fallback" class="mt-3 px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold">
                        Download File
                    </button>
                </div>
            `;
            const fallbackBtn = document.getElementById('preview-download-fallback');
            if (fallbackBtn) {
                fallbackBtn.addEventListener('click', () => {
                    window.ResourcesService.downloadResource(resource);
                });
            }
        }

        previewModal.classList.remove('hidden');
    }

    function closePreviewModal() {
        if (previewModal) {
            previewModal.classList.add('hidden');
        }
        if (previewObjectUrl) {
            URL.revokeObjectURL(previewObjectUrl);
            previewObjectUrl = null;
        }
        activePreviewResource = null;
    }

    // ----------------------------------------------------
    // 6. DELETE MODAL HANDLING
    // ----------------------------------------------------
    function promptDeleteModal(resource) {
        if (!deleteModal || !resource) return;
        pendingDeleteId = resource.id;
        if (deleteResourceTitle) {
            deleteResourceTitle.textContent = resource.name || 'Untitled Resource';
        }
        deleteModal.classList.remove('hidden');
    }

    function closeDeleteModal() {
        pendingDeleteId = null;
        if (deleteModal) {
            deleteModal.classList.add('hidden');
        }
    }

    async function confirmDeleteResource() {
        if (!pendingDeleteId) return;

        try {
            await window.ResourcesService.deleteResource(pendingDeleteId);
            showToast('Resource deleted successfully.');
            closeDeleteModal();
            await loadResources();
        } catch (err) {
            console.error('StudyOS: Error deleting resource', err);
            showToast(`Failed to delete resource: ${err.message}`, 'error');
        }
    }

    // ----------------------------------------------------
    // 7. EVENT LISTENERS
    // ----------------------------------------------------
    if (uploadBtn) {
        uploadBtn.addEventListener('click', () => {
            if (fileInput) fileInput.click();
        });
    }

    if (emptyUploadBtn) {
        emptyUploadBtn.addEventListener('click', () => {
            if (fileInput) fileInput.click();
        });
    }

    if (fileInput) {
        fileInput.addEventListener('change', async (e) => {
            const files = e.target.files;
            if (files && files.length > 0) {
                await handleFilesUpload(files);
            }
        });
    }

    if (searchInput) {
        searchInput.addEventListener('input', () => {
            renderResources();
        });
    }

    if (filterSelect) {
        filterSelect.addEventListener('change', () => {
            renderResources();
        });
    }

    if (sortSelect) {
        sortSelect.addEventListener('change', () => {
            renderResources();
        });
    }

    if (errorBannerClose) {
        errorBannerClose.addEventListener('click', hideErrorBanner);
    }

    // Preview modal actions
    if (previewModalClose) {
        previewModalClose.addEventListener('click', closePreviewModal);
    }

    if (previewDownloadBtn) {
        previewDownloadBtn.addEventListener('click', () => {
            if (activePreviewResource) {
                window.ResourcesService.downloadResource(activePreviewResource);
            }
        });
    }

    if (previewModal) {
        previewModal.addEventListener('click', (e) => {
            if (e.target === previewModal) {
                closePreviewModal();
            }
        });
    }

    // Delete modal actions
    if (deleteModalCancel) {
        deleteModalCancel.addEventListener('click', closeDeleteModal);
    }

    if (deleteModalConfirm) {
        deleteModalConfirm.addEventListener('click', confirmDeleteResource);
    }

    if (deleteModal) {
        deleteModal.addEventListener('click', (e) => {
            if (e.target === deleteModal) {
                closeDeleteModal();
            }
        });
    }

    // Global keyboard shortcuts (Escape to close modals)
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (previewModal && !previewModal.classList.contains('hidden')) {
                closePreviewModal();
            }
            if (deleteModal && !deleteModal.classList.contains('hidden')) {
                closeDeleteModal();
            }
        }
    });

    // Setup drag-and-drop
    setupDropzoneEvents();

    // Initial load
    await loadResources();
});

