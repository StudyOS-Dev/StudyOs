/**
 * StudyOS Phase 3 Test Suite
 * 
 * Verifies:
 * 1. File existence (resources-service.js, folder-resources.html, folder-resources.js, folder-nav.js)
 * 2. ResourcesService validation (extensions, MIME types, 25MB limit)
 * 3. File size formatting and categorization helpers
 * 4. Duplicate filename resolution
 * 5. IndexedDB storage engine mock & CRUD operations (scoped by user & folder)
 * 6. HTML structure and accessibility of folder-resources.html
 * 7. Controller actions in folder-resources.js (upload, drag-and-drop, preview, download, delete)
 * 8. Shared navigation tab integration in folder-nav.js (Resources tab enabled, active styling)
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

let passedTests = 0;
let failedTests = 0;

function it(name, fn) {
    try {
        fn();
        console.log(`  ✓ ${name}`);
        passedTests++;
    } catch (e) {
        console.error(`  ✗ ${name}`);
        console.error(e);
        failedTests++;
    }
}

async function itAsync(name, fn) {
    try {
        await fn();
        console.log(`  ✓ ${name}`);
        passedTests++;
    } catch (e) {
        console.error(`  ✗ ${name}`);
        console.error(e);
        failedTests++;
    }
}

console.log('\n--- 1. File Existence & Structure Checks ---');

const resourcesHtmlPath = path.resolve('folder-resources.html');
const resourcesJsPath = path.resolve('js/folder-resources.js');
const resourcesServicePath = path.resolve('js/resources-service.js');
const folderNavPath = path.resolve('js/folder-nav.js');

it('Required Phase 3 files exist', () => {
    assert(fs.existsSync(resourcesHtmlPath), 'folder-resources.html exists');
    assert(fs.existsSync(resourcesJsPath), 'js/folder-resources.js exists');
    assert(fs.existsSync(resourcesServicePath), 'js/resources-service.js exists');
    assert(fs.existsSync(folderNavPath), 'js/folder-nav.js exists');
});

console.log('\n--- 2. Testing ResourcesService Validation & Helpers ---');

const serviceCode = fs.readFileSync(resourcesServicePath, 'utf8');

const mockLocalStorage = {
    store: {
        currentUser: JSON.stringify({ name: 'Alex Johnson', email: 'alex@studyos.local' })
    },
    getItem(key) { return this.store[key] || null; },
    setItem(key, val) { this.store[key] = String(val); }
};

const mockWindow = {
    localStorage: mockLocalStorage,
    indexedDB: {}
};

const runServiceContext = new Function('window', 'localStorage', serviceCode);
runServiceContext(mockWindow, mockLocalStorage);
const service = mockWindow.ResourcesService;

it('ResourcesService is defined with complete API surface', () => {
    assert(service, 'ResourcesService should be attached to window');
    assert.strictEqual(typeof service.validateFile, 'function');
    assert.strictEqual(typeof service.saveResource, 'function');
    assert.strictEqual(typeof service.getResourcesByFolder, 'function');
    assert.strictEqual(typeof service.getResourceById, 'function');
    assert.strictEqual(typeof service.deleteResource, 'function');
    assert.strictEqual(typeof service.formatFileSize, 'function');
    assert.strictEqual(typeof service.getFileCategory, 'function');
    assert.strictEqual(service.MAX_FILE_SIZE, 25 * 1024 * 1024);
});

it('Validates supported file formats (PDF, PNG, JPG, JPEG, WEBP, TXT, MD)', () => {
    const validFiles = [
        { name: 'syllabus.pdf', size: 1024, type: 'application/pdf' },
        { name: 'diagram.png', size: 2048, type: 'image/png' },
        { name: 'photo.jpg', size: 4096, type: 'image/jpeg' },
        { name: 'photo2.jpeg', size: 4096, type: 'image/jpeg' },
        { name: 'graphic.webp', size: 512, type: 'image/webp' },
        { name: 'notes.txt', size: 256, type: 'text/plain' },
        { name: 'summary.md', size: 512, type: 'text/markdown' }
    ];

    validFiles.forEach(file => {
        const res = service.validateFile(file);
        assert.strictEqual(res.valid, true, `Expected ${file.name} to be valid, got: ${res.error}`);
    });
});

it('Rejects unsupported file formats (EXE, ZIP, DOCX, MP4, JS)', () => {
    const invalidFiles = [
        { name: 'malware.exe', size: 1024, type: 'application/x-msdownload' },
        { name: 'archive.zip', size: 1024, type: 'application/zip' },
        { name: 'doc.docx', size: 1024, type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
        { name: 'video.mp4', size: 1024, type: 'video/mp4' },
        { name: 'script.js', size: 1024, type: 'application/javascript' }
    ];

    invalidFiles.forEach(file => {
        const res = service.validateFile(file);
        assert.strictEqual(res.valid, false, `Expected ${file.name} to be invalid`);
        assert(res.error.includes('Unsupported file type'), 'Error should indicate unsupported file type');
    });
});

it('Enforces strict 25 MB per-file size limit', () => {
    const underLimit = { name: 'slides.pdf', size: 25 * 1024 * 1024, type: 'application/pdf' };
    assert.strictEqual(service.validateFile(underLimit).valid, true, '25MB exact should be valid');

    const overLimit = { name: 'huge_book.pdf', size: 25 * 1024 * 1024 + 1, type: 'application/pdf' };
    const overRes = service.validateFile(overLimit);
    assert.strictEqual(overRes.valid, false, 'Over 25MB should be invalid');
    assert(overRes.error.includes('25 MB limit'), 'Error should cite 25 MB limit');

    const emptyFile = null;
    assert.strictEqual(service.validateFile(emptyFile).valid, false);
});

it('Formats file sizes cleanly across byte scales', () => {
    assert.strictEqual(service.formatFileSize(0), '0 B');
    assert.strictEqual(service.formatFileSize(500), '500 B');
    assert.strictEqual(service.formatFileSize(1024), '1.0 KB');
    assert.strictEqual(service.formatFileSize(1536), '1.5 KB');
    assert.strictEqual(service.formatFileSize(1048576), '1.0 MB');
    assert.strictEqual(service.formatFileSize(25 * 1024 * 1024), '25.0 MB');
});

it('Categorizes files accurately for previews and icons', () => {
    assert.strictEqual(service.getFileCategory('application/pdf', 'doc.pdf'), 'pdf');
    assert.strictEqual(service.getFileCategory('image/png', 'pic.png'), 'image');
    assert.strictEqual(service.getFileCategory('image/jpeg', 'pic.jpg'), 'image');
    assert.strictEqual(service.getFileCategory('image/webp', 'pic.webp'), 'image');
    assert.strictEqual(service.getFileCategory('text/plain', 'read.txt'), 'text');
    assert.strictEqual(service.getFileCategory('text/markdown', 'notes.md'), 'markdown');
    assert.strictEqual(service.getFileCategory('', 'notes.md'), 'markdown');
});

console.log('\n--- 3. Testing IndexedDB Mock Operations & Data Scoping ---');

async function runStorageTests() {
    const inMemoryRecords = new Map();

    const mockIDBStore = {
        add(record) {
            const req = { onsuccess: null, onerror: null };
            setTimeout(() => {
                inMemoryRecords.set(record.id, record);
                if (req.onsuccess) req.onsuccess({ target: { result: record.id } });
            }, 0);
            return req;
        },
        get(id) {
            const req = { onsuccess: null, onerror: null };
            setTimeout(() => {
                const rec = inMemoryRecords.get(id) || null;
                if (req.onsuccess) req.onsuccess({ target: { result: rec } });
            }, 0);
            return req;
        },
        delete(id) {
            const req = { onsuccess: null, onerror: null };
            setTimeout(() => {
                inMemoryRecords.delete(id);
                if (req.onsuccess) req.onsuccess({ target: { result: undefined } });
            }, 0);
            return req;
        },
        getAll() {
            const req = { onsuccess: null, onerror: null };
            setTimeout(() => {
                const items = Array.from(inMemoryRecords.values());
                if (req.onsuccess) req.onsuccess({ target: { result: items } });
            }, 0);
            return req;
        },
        indexNames: { contains: () => false }
    };

    const mockIDBTransaction = {
        objectStore: () => mockIDBStore
    };

    const mockIDB = {
        objectStoreNames: { contains: () => true },
        transaction: () => mockIDBTransaction
    };

    const mockIndexedDB = {
        open(name, version) {
            const req = { onsuccess: null, onerror: null, onupgradeneeded: null };
            setTimeout(() => {
                if (req.onsuccess) req.onsuccess({ target: { result: mockIDB } });
            }, 0);
            return req;
        }
    };

    mockWindow.indexedDB = mockIndexedDB;
    runServiceContext(mockWindow, mockLocalStorage);
    const mockService = mockWindow.ResourcesService;

    await itAsync('Saves a valid resource into IndexedDB with metadata and blob', async () => {
        const dummyFile = {
            name: 'Lecture_1.pdf',
            size: 1048576,
            type: 'application/pdf',
            data: 'dummy binary data'
        };

        const saved = await mockService.saveResource('folder_bio_101', dummyFile);
        assert(saved.id.startsWith('res_'), 'ID should start with res_');
        assert.strictEqual(saved.name, 'Lecture_1.pdf');
        assert.strictEqual(saved.folderId, 'folder_bio_101');
        assert.strictEqual(saved.userEmail, 'alex@studyos.local');
        assert.strictEqual(saved.size, 1048576);
        assert(saved.createdAt, 'Should have createdAt timestamp');
    });

    await itAsync('Handles duplicate filenames gracefully by appending (1), (2)', async () => {
        const fileDup1 = {
            name: 'Lecture_1.pdf',
            size: 2048,
            type: 'application/pdf'
        };
        const savedDup1 = await mockService.saveResource('folder_bio_101', fileDup1);
        assert.strictEqual(savedDup1.name, 'Lecture_1 (1).pdf', 'Duplicate should become Lecture_1 (1).pdf');

        const fileDup2 = {
            name: 'Lecture_1.pdf',
            size: 2048,
            type: 'application/pdf'
        };
        const savedDup2 = await mockService.saveResource('folder_bio_101', fileDup2);
        assert.strictEqual(savedDup2.name, 'Lecture_1 (2).pdf', 'Second duplicate should become Lecture_1 (2).pdf');
    });

    await itAsync('Scopes getResourcesByFolder strictly to folderId and currentUser email', async () => {
        await mockService.saveResource('folder_chem_102', {
            name: 'Chem_Notes.txt',
            size: 512,
            type: 'text/plain'
        });

        const bioResources = await mockService.getResourcesByFolder('folder_bio_101');
        assert.strictEqual(bioResources.length, 3, 'Should find exactly 3 resources for bio folder');
        bioResources.forEach(r => {
            assert.strictEqual(r.folderId, 'folder_bio_101');
            assert.strictEqual(r.userEmail, 'alex@studyos.local');
        });

        const chemResources = await mockService.getResourcesByFolder('folder_chem_102');
        assert.strictEqual(chemResources.length, 1);
        assert.strictEqual(chemResources[0].name, 'Chem_Notes.txt');

        const emptyFolderRes = await mockService.getResourcesByFolder('folder_nonexistent');
        assert.deepStrictEqual(emptyFolderRes, []);
    });

    await itAsync('Retrieves single resource by ID and deletes resource', async () => {
        const bioResources = await mockService.getResourcesByFolder('folder_bio_101');
        const target = bioResources[0];

        const fetched = await mockService.getResourceById(target.id);
        assert.strictEqual(fetched.id, target.id);
        assert.strictEqual(fetched.name, target.name);

        const deleteResult = await mockService.deleteResource(target.id);
        assert.strictEqual(deleteResult, true);

        const afterDelete = await mockService.getResourceById(target.id);
        assert.strictEqual(afterDelete, null);

        const remainingBio = await mockService.getResourcesByFolder('folder_bio_101');
        assert.strictEqual(remainingBio.length, 2);
    });

    await itAsync('Rejects saving if file is invalid or folderId is missing', async () => {
        let threw = false;
        try {
            await mockService.saveResource('', { name: 'test.pdf', size: 100, type: 'application/pdf' });
        } catch (e) {
            threw = true;
            assert(e.message.includes('valid folder ID is required'));
        }
        assert.strictEqual(threw, true);

        threw = false;
        try {
            await mockService.saveResource('folder_123', { name: 'bad.exe', size: 100, type: 'application/exe' });
        } catch (e) {
            threw = true;
            assert(e.message.includes('Unsupported file type'));
        }
        assert.strictEqual(threw, true);
    });
}

console.log('\n--- 4. Testing HTML Structure & Integration ---');

const resourcesHtml = fs.readFileSync(resourcesHtmlPath, 'utf8');

it('folder-resources.html contains required layout elements', () => {
    assert(resourcesHtml.includes('id="folder-workspace-header"'), 'Header shell exists for folder-nav.js');
    assert(resourcesHtml.includes('id="dropzone"'), 'Dropzone element exists');
    assert(resourcesHtml.includes('id="file-input"'), 'Hidden file input exists');
    assert(resourcesHtml.includes('id="upload-btn"'), 'Upload button exists');
    assert(resourcesHtml.includes('id="search-resources-input"'), 'Search input exists');
    assert(resourcesHtml.includes('id="filter-type-select"'), 'Filter dropdown exists');
    assert(resourcesHtml.includes('id="sort-resources-select"'), 'Sort dropdown exists');
    assert(resourcesHtml.includes('id="resources-grid"'), 'Resources grid exists');
    assert(resourcesHtml.includes('id="resources-empty"'), 'Empty state exists');
    assert(resourcesHtml.includes('id="resources-loading"'), 'Loading indicator exists');
    assert(resourcesHtml.includes('id="preview-modal"'), 'Preview modal exists');
    assert(resourcesHtml.includes('id="delete-modal"'), 'Delete confirmation modal exists');
    assert(resourcesHtml.includes('src="js/auth.js"'), 'Includes auth.js');
    assert(resourcesHtml.includes('src="js/resources-service.js"'), 'Includes resources-service.js');
    assert(resourcesHtml.includes('src="js/folder-nav.js"'), 'Includes folder-nav.js');
    assert(resourcesHtml.includes('src="js/folder-resources.js"'), 'Includes folder-resources.js');
});

console.log('\n--- 5. Testing Controller Logic (folder-resources.js) ---');

const resourcesJs = fs.readFileSync(resourcesJsPath, 'utf8');

it('folder-resources.js implements required workspace behaviors', () => {
    assert(resourcesJs.includes('window.ResourcesService.getResourcesByFolder(folderId)'), 'Fetches resources scoped to active folder');
    assert(resourcesJs.includes('window.ResourcesService.validateFile'), 'Validates file before saving');
    assert(resourcesJs.includes('window.ResourcesService.saveResource'), 'Persists file to IndexedDB');
    assert(resourcesJs.includes('window.ResourcesService.deleteResource'), 'Removes file with confirmation');
    assert(resourcesJs.includes('window.ResourcesService.downloadResource'), 'Provides download triggering');
    assert(resourcesJs.includes('dropzone-active'), 'Handles dragover styling for dropzone');
    assert(resourcesJs.includes('openPreviewModal'), 'Implements preview modal logic');
    assert(resourcesJs.includes('promptDeleteModal'), 'Implements delete confirmation modal logic');
    assert(resourcesJs.includes('URL.revokeObjectURL'), 'Revokes object URLs to prevent memory leaks');
});

console.log('\n--- 6. Testing Navigation Integration (folder-nav.js) ---');

const folderNavCode = fs.readFileSync(folderNavPath, 'utf8');

it('folder-nav.js enables the Resources tab and detects active state', () => {
    assert(folderNavCode.includes("path.endsWith('folder-resources.html')"), 'Detects folder-resources.html as active page');
    assert(folderNavCode.includes("activeTab === 'resources'"), 'Applies active styling to Resources tab');
    assert(folderNavCode.includes('href="folder-resources.html?id='), 'Resources tab is an active link to folder-resources.html');
    assert(folderNavCode.includes('Folder Resources — '), 'Prefixes page title with Folder Resources');
    assert(folderNavCode.includes('title="Flashcards — Future proposal"'), 'Flashcards remains disabled with Soon');
    assert(folderNavCode.includes('title="Quizzes — Future proposal"'), 'Quizzes remains disabled with Soon');
});

(async () => {
    await runStorageTests();

    console.log(`\n========================================`);
    console.log(`Phase 3 Test Results: ${passedTests} Passed, ${failedTests} Failed`);
    console.log(`========================================\n`);

    if (failedTests > 0) {
        process.exit(1);
    }
})();

