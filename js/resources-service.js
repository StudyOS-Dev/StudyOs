/**
 * StudyOS - Resources Data Service (IndexedDB Implementation)
 * 
 * Provides client-side binary and metadata storage for folder study resources.
 * Files are stored as native Blobs in IndexedDB to avoid the 5MB localStorage quota,
 * while scoping all records by user email and folder ID.
 * 
 * Supported file formats (Max 25 MB per file):
 * - Documents: PDF (.pdf)
 * - Images: PNG (.png), JPG/JPEG (.jpg, .jpeg), WEBP (.webp)
 * - Plaintext & Markdown: TXT (.txt), Markdown (.md)
 */

(function (window) {
    'use strict';

    const DB_NAME = 'studyos_resources_db';
    const DB_VERSION = 1;
    const STORE_NAME = 'resources';
    const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25 MB in bytes

    const ALLOWED_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.txt', '.md'];
    const ALLOWED_MIME_TYPES = [
        'application/pdf',
        'image/png',
        'image/jpeg',
        'image/webp',
        'text/plain',
        'text/markdown',
        'text/x-markdown'
    ];

    // Helper: Get active user email from existing StudyOS session
    function getUserEmail() {
        try {
            const user = JSON.parse(localStorage.getItem('currentUser'));
            return user && user.email ? user.email : 'guest@studyos.local';
        } catch (e) {
            return 'guest@studyos.local';
        }
    }

    // Helper: Check IndexedDB availability
    function isIndexedDBAvailable() {
        try {
            return typeof window !== 'undefined' && 'indexedDB' in window && window.indexedDB !== null;
        } catch (e) {
            return false;
        }
    }

    // Initialize or open IndexedDB instance
    function openDatabase() {
        return new Promise((resolve, reject) => {
            if (!isIndexedDBAvailable()) {
                reject(new Error('IndexedDB is not supported or is blocked in this browser environment.'));
                return;
            }

            try {
                const request = window.indexedDB.open(DB_NAME, DB_VERSION);

                request.onupgradeneeded = (event) => {
                    const db = event.target.result;
                    if (!db.objectStoreNames.contains(STORE_NAME)) {
                        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                        store.createIndex('by_user', 'userEmail', { unique: false });
                        store.createIndex('by_folder', 'folderId', { unique: false });
                        store.createIndex('by_user_folder', ['userEmail', 'folderId'], { unique: false });
                    }
                };

                request.onsuccess = (event) => {
                    resolve(event.target.result);
                };

                request.onerror = (event) => {
                    reject(new Error(`Failed to open IndexedDB: ${event.target.error?.message || 'Unknown error'}`));
                };

                request.onblocked = () => {
                    console.warn('StudyOS: Resources IndexedDB database blocked. Please close other tabs.');
                };
            } catch (err) {
                reject(err);
            }
        });
    }

    // Utility: Format file size into human-readable string
    function formatFileSize(bytes) {
        if (typeof bytes !== 'number' || isNaN(bytes) || bytes <= 0) return '0 B';
        const units = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(1024));
        const formatted = (bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1);
        return `${formatted} ${units[i]}`;
    }

    // Utility: Get file category for UI icons and previews
    function getFileCategory(mimeType, filename = '') {
        const ext = '.' + filename.split('.').pop().toLowerCase();
        const mime = (mimeType || '').toLowerCase();

        if (mime === 'application/pdf' || ext === '.pdf') return 'pdf';
        if (mime.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) return 'image';
        if (['text/markdown', 'text/x-markdown'].includes(mime) || ext === '.md') return 'markdown';
        if (mime.startsWith('text/') || ext === '.txt') return 'text';
        return 'other';
    }

    // Helper: Infer MIME type from file extension if missing
    function getFallbackMime(filename) {
        const ext = '.' + filename.split('.').pop().toLowerCase();
        switch (ext) {
            case '.pdf': return 'application/pdf';
            case '.png': return 'image/png';
            case '.jpg':
            case '.jpeg': return 'image/jpeg';
            case '.webp': return 'image/webp';
            case '.txt': return 'text/plain';
            case '.md': return 'text/markdown';
            default: return 'application/octet-stream';
        }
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
                error: `Unsupported file type "${ext || mime}". Supported formats: PDF, PNG, JPG, JPEG, WEBP, TXT, MD.`
            };
        }

        return { valid: true };
    }

    /**
     * Generate a unique file name if one already exists in the same folder.
     * e.g., "report.pdf" -> "report (1).pdf" -> "report (2).pdf"
     * @param {string} folderId
     * @param {string} originalName
     * @returns {Promise<string>}
     */
    async function getUniqueFilename(folderId, originalName) {
        const existing = await getResourcesByFolder(folderId);
        const existingNames = new Set(existing.map(r => r.name.toLowerCase()));

        if (!existingNames.has(originalName.toLowerCase())) {
            return originalName;
        }

        const lastDot = originalName.lastIndexOf('.');
        const baseName = lastDot !== -1 ? originalName.slice(0, lastDot) : originalName;
        const extension = lastDot !== -1 ? originalName.slice(lastDot) : '';

        let counter = 1;
        let candidate = `${baseName} (${counter})${extension}`;
        while (existingNames.has(candidate.toLowerCase())) {
            counter++;
            candidate = `${baseName} (${counter})${extension}`;
        }

        return candidate;
    }

    /**
     * Get all resources belonging to a folder for the active user.
     * @param {string} folderId
     * @returns {Promise<Array<Object>>}
     */
    async function getResourcesByFolder(folderId) {
        if (!folderId) return [];

        const db = await openDatabase();
        const userEmail = getUserEmail();

        return new Promise((resolve, reject) => {
            try {
                const transaction = db.transaction([STORE_NAME], 'readonly');
                const store = transaction.objectStore(STORE_NAME);

                let request;
                // Use compound index if available
                if (store.indexNames.contains('by_user_folder')) {
                    const index = store.index('by_user_folder');
                    request = index.getAll(IDBKeyRange.only([userEmail, folderId]));
                } else if (store.indexNames.contains('by_folder')) {
                    const index = store.index('by_folder');
                    request = index.getAll(IDBKeyRange.only(folderId));
                } else {
                    request = store.getAll();
                }

                request.onsuccess = (event) => {
                    let results = event.target.result || [];
                    // Ensure strict user and folder scoping
                    results = results.filter(item => item.userEmail === userEmail && item.folderId === folderId);
                    // Default sort: newest first
                    results.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
                    resolve(results);
                };

                request.onerror = (event) => {
                    reject(new Error(`Failed to load resources: ${event.target.error?.message || 'Storage error'}`));
                };
            } catch (err) {
                reject(err);
            }
        });
    }

    /**
     * Get a single resource by ID.
     * @param {string} id
     * @returns {Promise<Object|null>}
     */
    async function getResourceById(id) {
        if (!id) return null;

        const db = await openDatabase();
        return new Promise((resolve, reject) => {
            try {
                const transaction = db.transaction([STORE_NAME], 'readonly');
                const store = transaction.objectStore(STORE_NAME);
                const request = store.get(id);

                request.onsuccess = (event) => {
                    resolve(event.target.result || null);
                };

                request.onerror = (event) => {
                    reject(new Error(`Failed to retrieve resource: ${event.target.error?.message}`));
                };
            } catch (err) {
                reject(err);
            }
        });
    }

    /**
     * Upload and store a resource in IndexedDB.
     * Validates size and type, resolves duplicate names, and stores binary Blob.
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

        const rawName = (customName || file.name || 'Untitled Resource').trim();
        const uniqueName = await getUniqueFilename(folderId, rawName);
        const userEmail = getUserEmail();

        const resourceRecord = {
            id: 'res_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9),
            userEmail: userEmail,
            folderId: folderId,
            name: uniqueName,
            originalName: rawName,
            type: file.type || getFallbackMime(uniqueName),
            size: file.size,
            blob: file, // File/Blob stored directly in IndexedDB
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        const db = await openDatabase();

        return new Promise((resolve, reject) => {
            try {
                const transaction = db.transaction([STORE_NAME], 'readwrite');
                const store = transaction.objectStore(STORE_NAME);
                const request = store.add(resourceRecord);

                request.onsuccess = () => {
                    resolve(resourceRecord);
                };

                request.onerror = (event) => {
                    const error = event.target.error;
                    if (error && (error.name === 'QuotaExceededError' || error.name === 'QuotaExceeded')) {
                        reject(new Error('IndexedDB storage quota exceeded. Please free up browser storage space.'));
                    } else {
                        reject(new Error(`Failed to save resource: ${error?.message || 'Storage write failed.'}`));
                    }
                };

                transaction.onerror = (event) => {
                    const error = event.target.error;
                    if (error && (error.name === 'QuotaExceededError' || error.name === 'QuotaExceeded')) {
                        reject(new Error('IndexedDB storage quota exceeded. Please free up browser storage space.'));
                    }
                };
            } catch (err) {
                reject(err);
            }
        });
    }

    /**
     * Delete a resource by ID from IndexedDB.
     * @param {string} id
     * @returns {Promise<boolean>}
     */
    async function deleteResource(id) {
        if (!id) return false;

        const db = await openDatabase();

        return new Promise((resolve, reject) => {
            try {
                const transaction = db.transaction([STORE_NAME], 'readwrite');
                const store = transaction.objectStore(STORE_NAME);
                const request = store.delete(id);

                request.onsuccess = () => {
                    resolve(true);
                };

                request.onerror = (event) => {
                    reject(new Error(`Failed to delete resource: ${event.target.error?.message}`));
                };
            } catch (err) {
                reject(err);
            }
        });
    }

    /**
     * Trigger a client-side download for a stored resource.
     * @param {Object} resource
     */
    function downloadResource(resource) {
        if (!resource || !resource.blob) {
            console.error('StudyOS: Invalid resource or missing blob data for download.');
            return;
        }

        const url = URL.createObjectURL(resource.blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = resource.name || 'download';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);
    }

    // Expose public API on window.ResourcesService
    window.ResourcesService = {
        validateFile,
        getResourcesByFolder,
        getResourceById,
        saveResource,
        deleteResource,
        downloadResource,
        formatFileSize,
        getFileCategory,
        isIndexedDBAvailable,
        MAX_FILE_SIZE,
        ALLOWED_EXTENSIONS,
        ALLOWED_MIME_TYPES
    };

})(typeof window !== 'undefined' ? window : this);

