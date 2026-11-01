/**
 * StudyOS - Resources Data Service (Backend API Integration)
 * 
 * Provides client-side interface for persistent backend filesystem storage
 * and MongoDB metadata management. All operations are authenticated via
 * session cookies and scoped strictly to the authenticated user and folder.
 * 
 * Supported file formats (Max 25 MB per file):
 * - Documents: PDF (.pdf)
 * - Images: PNG (.png), JPG/JPEG (.jpg, .jpeg), WEBP (.webp)
 * - Plaintext & Markdown: TXT (.txt), Markdown (.md)
 */

(function (window) {
    'use strict';

    const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25 MB in bytes

    const ALLOWED_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.txt', '.md', '.pptx', '.ppt', '.ppsx'];
    const ALLOWED_MIME_TYPES = [
        'application/pdf',
        'image/png',
        'image/jpeg',
        'image/webp',
        'text/plain',
        'text/markdown',
        'text/x-markdown',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.slideshow'
    ];

    /**
     * Legacy IndexedDB check maintained for backward compatibility.
     * Always returns true to prevent legacy UI gates from failing.
     */
    function isIndexedDBAvailable() {
        return true;
    }

    /**
     * Utility: Format file size into human-readable string
     */
    function formatFileSize(bytes) {
        if (typeof bytes !== 'number' || isNaN(bytes) || bytes <= 0) return '0 B';
        const units = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(1024));
        const formatted = (bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1);
        return `${formatted} ${units[i]}`;
    }

    /**
     * Utility: Get file category for UI icons and previews
     */
    function getFileCategory(mimeType, filename = '') {
        const ext = '.' + filename.split('.').pop().toLowerCase();
        const mime = (mimeType || '').toLowerCase();

        if (
            mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
            mime === 'application/vnd.ms-powerpoint' ||
            mime === 'application/vnd.openxmlformats-officedocument.presentationml.slideshow' ||
            ['.pptx', '.ppt', '.ppsx'].includes(ext)
        ) return 'presentation';
        if (mime === 'application/pdf' || ext === '.pdf') return 'pdf';
        if (mime.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) return 'image';
        if (['text/markdown', 'text/x-markdown'].includes(mime) || ext === '.md') return 'markdown';
        if (mime.startsWith('text/') || ext === '.txt') return 'text';
        return 'other';
    }

    /**
     * Validate an incoming file before storage.
     * @param {File|Blob} file
     * @returns {{ valid: boolean, error?: string }}
     */
    function validateFile(file) {
        if (!file) {
            return { valid: false, error: 'No file provided for upload.' };
        }

        // 1. File size limit check (25 MB)
        if (file.size > MAX_FILE_SIZE) {
            return {
                valid: false,
                error: `File size exceeds the 25 MB limit (${formatFileSize(file.size)}). Please choose a smaller file.`
            };
        }

        // 2. Format / extension validation
        const filename = file.name || '';
        const ext = filename.includes('.') ? ('.' + filename.split('.').pop().toLowerCase()) : '';
        const mime = (file.type || '').toLowerCase();

        const isExtensionAllowed = ALLOWED_EXTENSIONS.includes(ext);
        const isMimeAllowed = ALLOWED_MIME_TYPES.includes(mime);

        if (!isExtensionAllowed && !isMimeAllowed) {
            return {
                valid: false,
                error: `Unsupported file type "${ext || mime}". Supported formats: PDF, PNG, JPG, JPEG, WEBP, TXT, MD, PPT, PPTX, PPSX.`
            };
        }

        return { valid: true };
    }

    /**
     * Get preview endpoint URL for a resource
     * @param {string} id
     * @returns {string}
     */
    function getPreviewUrl(id) {
        if (!id) return '';
        return `/api/resources/${encodeURIComponent(id)}/preview`;
    }

    /**
     * Get download endpoint URL for a resource
     * @param {string} id
     * @returns {string}
     */
    function getDownloadUrl(id) {
        if (!id) return '';
        return `/api/resources/${encodeURIComponent(id)}/download`;
    }

    /**
     * Get all resources belonging to a folder for the authenticated user.
     * @param {string} folderId
     * @returns {Promise<Array<Object>>}
     */
    async function getResourcesByFolder(folderId) {
        if (!folderId) return [];

        const response = await fetch(`/api/folders/${encodeURIComponent(folderId)}/resources`, {
            method: 'GET',
            headers: {
                'Accept': 'application/json'
            },
            credentials: 'same-origin'
        });

        if (!response.ok) {
            let errorMsg = 'Failed to load resources.';
            try {
                const errData = await response.json();
                errorMsg = errData.message || errorMsg;
            } catch (e) {
                // Ignore parse errors on non-JSON response
            }
            throw new Error(errorMsg);
        }

        const data = await response.json();
        const resources = data.resources || [];

        // Ensure each item has normalized properties for UI consumers
        return resources.map(res => ({
            ...res,
            id: res.id || res._id,
            type: res.type || res.mimeType,
            previewUrl: getPreviewUrl(res.id || res._id),
            downloadUrl: getDownloadUrl(res.id || res._id)
        }));
    }

    /**
     * Get a single resource by ID.
     * @param {string} id
     * @returns {Promise<Object|null>}
     */
    async function getResourceById(id) {
        if (!id) return null;

        const response = await fetch(`/api/resources/${encodeURIComponent(id)}`, {
            method: 'GET',
            headers: {
                'Accept': 'application/json'
            },
            credentials: 'same-origin'
        });

        if (response.status === 404) {
            return null;
        }

        if (!response.ok) {
            let errorMsg = 'Failed to retrieve resource.';
            try {
                const errData = await response.json();
                errorMsg = errData.message || errorMsg;
            } catch (e) {
                // Ignore parse errors
            }
            throw new Error(errorMsg);
        }

        const data = await response.json();
        const resource = data.resource || data;
        return {
            ...resource,
            id: resource.id || resource._id,
            type: resource.type || resource.mimeType,
            previewUrl: getPreviewUrl(resource.id || resource._id),
            downloadUrl: getDownloadUrl(resource.id || resource._id)
        };
    }

    /**
     * Upload and store a resource via the backend API.
     * @param {string} folderId
     * @param {File|Blob} file
     * @param {string} [customName]
     * @returns {Promise<Object>}
     */
    async function saveResource(folderId, file, customName) {
        if (!folderId) {
            throw new Error('A valid folder ID is required to save a resource.');
        }

        const validation = validateFile(file);
        if (!validation.valid) {
            throw new Error(validation.error);
        }

        const formData = new FormData();
        formData.append('file', file, file.name || customName || 'upload');
        if (customName && customName.trim()) {
            formData.append('name', customName.trim());
        }

        const response = await fetch(`/api/folders/${encodeURIComponent(folderId)}/resources`, {
            method: 'POST',
            body: formData,
            credentials: 'same-origin'
        });

        if (!response.ok) {
            let errorMsg = 'Failed to upload resource.';
            try {
                const errData = await response.json();
                errorMsg = errData.message || errorMsg;
            } catch (e) {
                // Ignore parse errors
            }
            throw new Error(errorMsg);
        }

        const data = await response.json();
        const created = data.resource || data;
        return {
            ...created,
            id: created.id || created._id,
            type: created.type || created.mimeType,
            previewUrl: getPreviewUrl(created.id || created._id),
            downloadUrl: getDownloadUrl(created.id || created._id)
        };
    }

    /**
     * Delete a resource by ID via the backend API.
     * @param {string} id
     * @returns {Promise<boolean>}
     */
    async function deleteResource(id) {
        if (!id) return false;

        const response = await fetch(`/api/resources/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            credentials: 'same-origin'
        });

        if (!response.ok) {
            let errorMsg = 'Failed to delete resource.';
            try {
                const errData = await response.json();
                errorMsg = errData.message || errorMsg;
            } catch (e) {
                // Ignore parse errors
            }
            throw new Error(errorMsg);
        }

        return true;
    }

    /**
     * Trigger a client-side download for a resource.
     * @param {Object} resource
     */
    function downloadResource(resource) {
        if (!resource) {
            console.error('StudyOS: Invalid resource provided for download.');
            return;
        }

        // If legacy Blob object is passed
        if (resource.blob && !resource.id) {
            const url = URL.createObjectURL(resource.blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = resource.name || 'download';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            return;
        }

        const resourceId = resource.id || resource._id;
        if (!resourceId) {
            console.error('StudyOS: Missing resource ID for download.');
            return;
        }

        const downloadUrl = getDownloadUrl(resourceId);
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = resource.name || 'download';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    }

    // Expose public API on window.ResourcesService
    window.ResourcesService = {
        validateFile,
        getResourcesByFolder,
        getResourceById,
        saveResource,
        deleteResource,
        downloadResource,
        getPreviewUrl,
        getDownloadUrl,
        formatFileSize,
        getFileCategory,
        isIndexedDBAvailable,
        MAX_FILE_SIZE,
        ALLOWED_EXTENSIONS,
        ALLOWED_MIME_TYPES
    };

})(typeof window !== 'undefined' ? window : this);
