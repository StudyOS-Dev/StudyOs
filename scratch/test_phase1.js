const fs = require('fs');
const path = require('path');

console.log('--- RUNNING PHASE 1 VERIFICATION SUITE ---');

let passed = 0;
let failed = 0;

function assert(condition, message) {
    if (condition) {
        console.log(`[PASS] ${message}`);
        passed++;
    } else {
        console.error(`[FAIL] ${message}`);
        failed++;
    }
}

// 1. Check file existence
const folderNavPath = path.resolve('c:/Users/Aadil/Desktop/Projects/StudyOs/js/folder-nav.js');
const folderHtmlPath = path.resolve('c:/Users/Aadil/Desktop/Projects/StudyOs/folder.html');
const dashboardPath = path.resolve('c:/Users/Aadil/Desktop/Projects/StudyOs/dashboard.html');
const libraryPath = path.resolve('c:/Users/Aadil/Desktop/Projects/StudyOs/library.html');

assert(fs.existsSync(folderNavPath), 'js/folder-nav.js exists');
assert(fs.existsSync(folderHtmlPath), 'folder.html exists');

// 2. Check folder.html contents
const folderHtml = fs.readFileSync(folderHtmlPath, 'utf8');
assert(folderHtml.includes('id="folder-workspace-header"'), 'folder.html contains #folder-workspace-header');
assert(folderHtml.includes('src="js/auth.js"'), 'folder.html includes auth.js');
assert(folderHtml.includes('src="js/folder-nav.js"'), 'folder.html includes folder-nav.js');
assert(folderHtml.includes('src="js/folder.js"'), 'folder.html preserves folder.js');

// 3. Check global sidebar isolation
assert(!folderHtml.includes('w-[280px] z-50 border-r'), 'folder.html does not render the global 280px sidebar');

const dashboardHtml = fs.readFileSync(dashboardPath, 'utf8');
const libraryHtml = fs.readFileSync(libraryPath, 'utf8');
assert(dashboardHtml.includes('w-[280px] z-50 border-r'), 'dashboard.html preserves the global 280px sidebar');
assert(libraryHtml.includes('w-[280px] z-50 border-r'), 'library.html preserves the global 280px sidebar');

// 4. Test folder-nav.js rendering logic via simulated DOM
const folderNavCode = fs.readFileSync(folderNavPath, 'utf8');

// Simulate browser environment for folder-nav.js
function runNavTest(urlQuery, currentUser, folders) {
    let title = '';
    const header = { className: '', innerHTML: '' };
    const main = { className: '', innerHTML: '', appendChild(el) { this.innerHTML += el.outerHTML || el; } };
    
    const mockStorage = {
        currentUser: currentUser ? JSON.stringify(currentUser) : null,
        folders: folders ? JSON.stringify(folders) : null
    };

    const windowMock = {
        location: {
            pathname: '/folder.html',
            search: urlQuery
        }
    };

    const documentMock = {
        getElementById(id) {
            if (id === 'folder-workspace-header') return header;
            return null;
        },
        querySelector(sel) {
            if (sel === 'main') return main;
            return null;
        },
        createElement(tag) {
            return {
                tag,
                className: '',
                innerHTML: '',
                get outerHTML() {
                    return `<${tag} class="${this.className}">${this.innerHTML}</${tag}>`;
                }
            };
        },
        readyState: 'complete',
        addEventListener() {},
        get title() { return title; },
        set title(t) { title = t; }
    };

    const localStorageMock = {
        getItem(key) { return mockStorage[key] || null; }
    };

    const fn = new Function('window', 'document', 'localStorage', folderNavCode);
    fn(windowMock, documentMock, localStorageMock);

    return { title, header, main };
}

// Test Case A: Valid Folder
const testUser = { name: 'Aadil Khan', email: 'aadil@example.com' };
const testFolders = {
    'aadil@example.com': [
        { id: 'f-101', name: 'Machine Learning', itemCount: 3, lastModified: new Date().toISOString() }
    ]
};

const resValid = runNavTest('?id=f-101', testUser, testFolders);
assert(resValid.title.includes('Machine Learning'), 'Title set to folder name for valid folder');
assert(resValid.header.innerHTML.includes('Machine Learning'), 'Header contains folder name');
assert(resValid.header.innerHTML.includes('href="library.html"'), 'Header contains Library return link');
assert(resValid.header.innerHTML.includes('AI Chat'), 'Header contains AI Chat tab');
assert(resValid.header.innerHTML.includes('bg-primary-container/20'), 'AI Chat tab is styled as active');
assert(resValid.header.innerHTML.includes('disabled'), 'Notes & Resources tabs are disabled');
assert(resValid.header.innerHTML.includes('Soon'), 'Tabs display Soon badges');
assert(resValid.header.innerHTML.includes('href="dashboard.html"'), 'Header contains Dashboard link');
assert(resValid.header.innerHTML.includes('AK'), 'User avatar displays correct initials for Aadil Khan');

// Test Case B: Invalid Folder ID
const resInvalid = runNavTest('?id=non-existent-id', testUser, testFolders);
assert(resInvalid.title.includes('Folder Not Found'), 'Title indicates Folder Not Found on invalid ID');
assert(resInvalid.header.innerHTML.includes('Folder Not Found'), 'Header shows Folder Not Found warning');
assert(resInvalid.header.innerHTML.includes('href="library.html"'), 'Header provides Go to Library link on invalid ID');
assert(resInvalid.main.innerHTML.includes('Folder Not Found'), 'Main container displays non-destructive error banner');

// Test Case C: Missing Folder ID
const resMissing = runNavTest('', testUser, testFolders);
assert(resMissing.title.includes('Folder Not Found'), 'Title indicates Folder Not Found when id parameter is omitted');
assert(resMissing.header.innerHTML.includes('Folder Not Found'), 'Header shows Folder Not Found warning when id is omitted');

console.log(`\nRESULTS: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
