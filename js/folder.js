function getItems(folderId) {
    const allItems = JSON.parse(localStorage.getItem('items')) || {};
    return allItems[folderId] || [];
}

function saveItems(folderId, updatedArray) {
    const allItems = JSON.parse(localStorage.getItem('items')) || {};
    allItems[folderId] = updatedArray;
    localStorage.setItem('items', JSON.stringify(allItems));
}

function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, tag => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        "'": '&#39;',
        '"': '&quot;'
    }[tag] || tag));
}

// document.addEventListener('DOMContentLoaded', () => {
//     const urlParams = new URLSearchParams(window.location.search);
//     const folderId = urlParams.get('id');
//     const currentUser = JSON.parse(localStorage.getItem("currentUser"));
//     console.log('Current User:', currentUser);
//     console.log('Folder:', folderId);
//     // 1. Dynamic Folder Data Loading
//     if (folderId && currentUser) {
//         const allFolders = JSON.parse(localStorage.getItem('folders')) || {};
//         const userFolders = allFolders[currentUser.email] || [];
//         const currentFolder = userFolders.find(f => f.id === folderId);
//         console.log('All Folders:', userFolders);
//         console.log('Current Folder:', currentFolder);
//         if (currentFolder) {
//             const folderName = currentFolder.name;
//             document.getElementById('folder-breadcrumb').textContent = folderName;
//             document.title = `StudyOS - ${folderName} Workspace`;
//             console.log('Rendering modules for folder:', folderId);
//             renderModules(folderId);
//         }
//     }

//     // 2. Interactive Module Switching
//     const moduleCards = document.querySelectorAll('.module-card');
//     const activeContextPill = document.getElementById('active-context-pill');
//     const chatStream = document.getElementById('chat-stream');

//     // moduleCards.forEach(card => {
//     //     card.addEventListener('click', () => {
//     //         moduleCards.forEach(c => {
//     //             c.classList.remove('active', 'ai-glow', 'bg-surface-variant/60', 'border-primary-container/60');
//     //             c.classList.add('glass-panel', 'border-outline-variant/30');
//     //             const checkIcon = c.querySelector('.material-symbols-outlined');
//     //             if (checkIcon && checkIcon.textContent === 'check_circle') {
//     //                 checkIcon.textContent = 'radio_button_unchecked';
//     //                 checkIcon.classList.remove('text-primary');
//     //                 checkIcon.classList.add('text-outline');
//     //             }
//     //         });

//     //         card.classList.add('active', 'ai-glow', 'bg-surface-variant/60', 'border-primary-container/60');
//     //         card.classList.remove('glass-panel');
//     //         const icon = card.querySelector('.material-symbols-outlined');
//     //         if (icon && (icon.textContent === 'radio_button_unchecked' || icon.textContent === 'lock')) {
//     //             icon.textContent = 'check_circle';
//     //             icon.classList.add('text-primary');
//     //             icon.classList.remove('text-outline');
//     //         }

//     //         const contextName = card.getAttribute('data-context');
//     //         if (contextName && activeContextPill) {
//     //             activeContextPill.innerHTML = `
//     //                         <span class="w-1.5 h-1.5 rounded-full bg-primary-container animate-pulse"></span>
//     //                         Context: ${contextName}
//     //                     `;

//     //             // Add system notice in chat
//     //             appendSystemMessage(`Switched active AI context to: <strong>${contextName}</strong>`);
//     //         }
//     //     });
//     // });

//     // 3. Module Filter Tabs & Top Mode Switcher Sync
//     const filterTabs = document.querySelectorAll('.filter-tab');
//     const topModeBtns = document.querySelectorAll('.view-mode-btn');

//     function applyFilter(filterType) {
//         filterTabs.forEach(t => {
//             const match = t.getAttribute('data-filter') === filterType;
//             t.classList.toggle('bg-primary-container/20', match);
//             t.classList.toggle('text-primary', match);
//             t.classList.toggle('border', match);
//             t.classList.toggle('border-primary-container/30', match);
//             t.classList.toggle('text-on-surface-variant', !match);
//         });

//         topModeBtns.forEach(t => {
//             const match = t.getAttribute('data-filter') === filterType;
//             t.classList.toggle('bg-primary-container/20', match);
//             t.classList.toggle('text-primary', match);
//             t.classList.toggle('border', match);
//             t.classList.toggle('border-primary-container/30', match);
//             t.classList.toggle('text-on-surface-variant', !match);
//         });

//         moduleCards.forEach(card => {
//             const cardType = card.getAttribute('data-type');
//             if (filterType === 'all' || cardType === filterType) {
//                 card.style.display = 'block';
//             } else {
//                 card.style.display = 'none';
//             }
//         });
//     }

//     filterTabs.forEach(tab => {
//         tab.addEventListener('click', () => {
//             applyFilter(tab.getAttribute('data-filter') || 'all');
//         });
//     });

//     topModeBtns.forEach(btn => {
//         btn.addEventListener('click', () => {
//             applyFilter(btn.getAttribute('data-filter') || 'all');
//         });
//     });

//     // 4. Quick Chips & Prompt Buttons
//     document.querySelectorAll('.quick-chip, .prompt-reply-btn').forEach(btn => {
//         btn.addEventListener('click', () => {
//             const prompt = btn.getAttribute('data-prompt') || btn.textContent.trim().replace(/^⚡|📐|❓|🗂️\s*/, '');
//             handleUserSubmit(prompt);
//         });
//     });

//     // 5. Chat Submission & AI Simulation
//     const chatForm = document.getElementById('chat-form');
//     const chatInput = document.getElementById('chat-input');

//     chatForm.addEventListener('submit', (e) => {
//         e.preventDefault();
//         const text = chatInput.value.trim();
//         if (text) {
//             handleUserSubmit(text);
//             chatInput.value = '';
//         }
//     });

//     function handleUserSubmit(messageText) {
//         appendUserMessage(messageText);
//         showTypingIndicator();

//         setTimeout(() => {
//             removeTypingIndicator();
//             generateAIResponse(messageText);
//         }, 700);
//     }

//     function appendUserMessage(text) {
//         const userDiv = document.createElement('div');
//         userDiv.className = 'flex gap-3 max-w-[92%] md:max-w-[85%] self-end flex-row-reverse';
//         userDiv.innerHTML = `
//                     <div class="w-7 h-7 rounded-full bg-surface-variant flex-shrink-0 flex items-center justify-center border border-outline-variant mt-0.5 text-on-surface shadow-sm">
//                         <span class="material-symbols-outlined text-[15px]">person</span>
//                     </div>
//                     <div class="bg-primary-container/15 border border-primary-container/35 rounded-2xl rounded-tr-sm p-3.5 text-xs md:text-sm text-on-background leading-relaxed shadow-sm">
//                         <p>${escapeHTML(text)}</p>
//                     </div>
//                 `;
//         chatStream.appendChild(userDiv);
//         chatStream.scrollTop = chatStream.scrollHeight;
//     }

//     function appendSystemMessage(htmlContent) {
//         const sysDiv = document.createElement('div');
//         sysDiv.className = 'flex justify-center my-1';
//         sysDiv.innerHTML = `
//                     <div class="px-3 py-1 rounded-full bg-surface-container-high/80 border border-outline-variant/30 text-[11px] font-code-sm text-on-surface-variant flex items-center gap-1.5 shadow-sm">
//                         <span class="material-symbols-outlined text-[13px] text-primary">sync_alt</span>
//                         <span>${htmlContent}</span>
//                     </div>
//                 `;
//         chatStream.appendChild(sysDiv);
//         chatStream.scrollTop = chatStream.scrollHeight;
//     }

//     let typingElement = null;
//     function showTypingIndicator() {
//         if (typingElement) return;
//         typingElement = document.createElement('div');
//         typingElement.className = 'flex gap-3 max-w-[85%]';
//         typingElement.id = 'typing-indicator';
//         typingElement.innerHTML = `
//                     <div class="w-7 h-7 rounded-full bg-primary-container/20 flex-shrink-0 flex items-center justify-center border border-primary-container/50 mt-0.5 text-primary-container">
//                         <span class="material-symbols-outlined text-[15px]">smart_toy</span>
//                     </div>
//                     <div class="bg-surface-variant/40 border border-outline-variant/30 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5 text-on-surface-variant">
//                         <span class="w-1.5 h-1.5 rounded-full bg-primary animate-bounce"></span>
//                         <span class="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:0.2s]"></span>
//                         <span class="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:0.4s]"></span>
//                     </div>
//                 `;
//         chatStream.appendChild(typingElement);
//         chatStream.scrollTop = chatStream.scrollHeight;
//     }

//     function removeTypingIndicator() {
//         if (typingElement) {
//             typingElement.remove();
//             typingElement = null;
//         }
//     }

//     function generateAIResponse(query) {
//         const aiDiv = document.createElement('div');
//         aiDiv.className = 'flex gap-3 max-w-[92%] md:max-w-[85%]';

//         let responseHTML = '';
//         const lower = query.toLowerCase();

//         if (lower.includes('quiz') || lower.includes('question')) {
//             responseHTML = `
//                         <p class="mb-2 font-medium text-primary">🧠 Quick Knowledge Check:</p>
//                         <div class="bg-surface-container-lowest/80 border border-outline-variant/30 rounded-xl p-3 mb-2 space-y-2">
//                             <p class="text-xs font-semibold text-on-surface">Q1. Why does ReLU overcome the vanishing gradient problem?</p>
//                             <div class="space-y-1 text-xs">
//                                 <button class="w-full text-left p-2 rounded bg-surface/50 hover:bg-primary-container/20 border border-outline-variant/20 transition-colors">A. Its derivative is constant (1) for positive values.</button>
//                                 <button class="w-full text-left p-2 rounded bg-surface/50 hover:bg-primary-container/20 border border-outline-variant/20 transition-colors">B. It squashes outputs between 0 and 1.</button>
//                                 <button class="w-full text-left p-2 rounded bg-surface/50 hover:bg-primary-container/20 border border-outline-variant/20 transition-colors">C. It uses an exponential calculation.</button>
//                             </div>
//                         </div>
//                         <p class="text-[11px] text-on-surface-variant">Click the correct option above to test your recall!</p>
//                     `;
//         } else if (lower.includes('flashcard')) {
//             responseHTML = `
//                         <p class="mb-2 font-medium text-primary">🗂️ Generated Flashcards from Current Context:</p>
//                         <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2 text-xs">
//                             <div class="p-2.5 rounded-lg bg-surface/70 border border-primary-container/30">
//                                 <span class="text-[10px] text-primary block font-code-sm">CARD #1</span>
//                                 <strong class="text-on-surface">Vanishing Gradient:</strong>
//                                 <p class="text-on-surface-variant text-[11px] mt-1">When gradients become too small for backpropagation to effectively update early layers.</p>
//                             </div>
//                             <div class="p-2.5 rounded-lg bg-surface/70 border border-primary-container/30">
//                                 <span class="text-[10px] text-secondary block font-code-sm">CARD #2</span>
//                                 <strong class="text-on-surface">He Initialization:</strong>
//                                 <p class="text-on-surface-variant text-[11px] mt-1">Weight initialization technique optimized specifically for ReLU activation layers.</p>
//                             </div>
//                         </div>
//                     `;
//         } else {
//             responseHTML = `
//                         <p class="mb-2">Here is what the StudyOS Neural Engine analyzed regarding "<strong>${escapeHTML(query)}</strong>":</p>
//                         <p class="text-on-surface-variant mb-2 leading-relaxed">
//                             In deep feedforward architectures, weight updates are driven by \\(\\Delta w = -\\eta \\frac{\\partial L}{\\partial w}\\). Using our indexed knowledge base, this connects directly to the gradient chain rule step in <strong>Module 02: Backpropagation</strong>.
//                         </p>
//                         <div class="flex gap-2 mt-2">
//                             <button class="px-2.5 py-1 rounded bg-primary-container/20 text-primary border border-primary-container/30 text-xs hover:brightness-110 transition-all">
//                                 📊 View Graph
//                             </button>
//                             <button class="px-2.5 py-1 rounded bg-surface-variant/40 text-on-surface-variant border border-outline-variant/30 text-xs hover:text-on-surface transition-all">
//                                 📝 Save to Notes
//                             </button>
//                         </div>
//                     `;
//         }

//         aiDiv.innerHTML = `
//                     <div class="w-7 h-7 rounded-full bg-primary-container/20 flex-shrink-0 flex items-center justify-center border border-primary-container/50 mt-0.5 text-primary-container shadow-sm">
//                         <span class="material-symbols-outlined text-[15px]">smart_toy</span>
//                     </div>
//                     <div class="bg-surface-variant/40 border border-outline-variant/30 rounded-2xl rounded-tl-sm p-3.5 text-xs md:text-sm text-on-surface leading-relaxed w-full shadow-sm">
//                         ${responseHTML}
//                     </div>
//                 `;
//         chatStream.appendChild(aiDiv);
//         if (window.renderMathInElement) {
//             renderMathInElement(aiDiv, {
//                 delimiters: [
//                     { left: '$$', right: '$$', display: true },
//                     { left: '\\(', right: '\\)', display: false }
//                 ]
//             });
//         }
//         chatStream.scrollTop = chatStream.scrollHeight;
//     }

//     // 6. Clear Chat Action
//     document.getElementById('clear-chat-btn').addEventListener('click', () => {
//         if (confirm('Clear the current workspace chat history?')) {
//             chatStream.innerHTML = '';
//             appendSystemMessage('Chat session reset. Select a module or ask a question to start.');
//         }
//     });

//     // 7. Fullscreen & Canvas Expand Toggle
//     const fullscreenBtn = document.getElementById('fullscreen-toggle');
//     const panelExpandBtn = document.getElementById('panel-expand-btn');
//     const aiWorkspacePanel = document.getElementById('ai-workspace-panel');

//     function toggleExpand() {
//         aiWorkspacePanel.classList.toggle('fixed');
//         aiWorkspacePanel.classList.toggle('inset-2');
//         aiWorkspacePanel.classList.toggle('z-50');
//         const isExpanded = aiWorkspacePanel.classList.contains('fixed');
//         panelExpandBtn.querySelector('.material-symbols-outlined').textContent = isExpanded ? 'close_fullscreen' : 'open_in_full';
//     }

//     if (panelExpandBtn) panelExpandBtn.addEventListener('click', toggleExpand);
//     if (fullscreenBtn) fullscreenBtn.addEventListener('click', () => {
//         if (!document.fullscreenElement) {
//             document.documentElement.requestFullscreen().catch(() => { });
//         } else {
//             document.exitFullscreen().catch(() => { });
//         }
//     });
// });

const urlParams = new URLSearchParams(window.location.search);
const folderId = urlParams.get('id');
const currentUser = JSON.parse(localStorage.getItem("currentUser"));
console.log('Current User:', currentUser);
console.log('Folder:', folderId);
// 1. Dynamic Folder Data Loading
if (folderId && currentUser) {
    const allFolders = JSON.parse(localStorage.getItem('folders')) || {};
    const userFolders = allFolders[currentUser.email] || [];
    const currentFolder = userFolders.find(f => f.id === folderId);
    console.log('All Folders:', userFolders);
    console.log('Current Folder:', currentFolder);
    if (currentFolder) {
        const folderName = currentFolder.name;
        document.getElementById('folder-breadcrumb').textContent = folderName;
        document.title = `StudyOS - ${folderName} Workspace`;
        console.log('Rendering modules for folder:', folderId);
        renderModules(folderId);
    }
}

// 2. Interactive Module Switching
const moduleCards = document.querySelectorAll('.module-card');
const activeContextPill = document.getElementById('active-context-pill');
const chatStream = document.getElementById('chat-stream');

// moduleCards.forEach(card => {
//     card.addEventListener('click', () => {
//         moduleCards.forEach(c => {
//             c.classList.remove('active', 'ai-glow', 'bg-surface-variant/60', 'border-primary-container/60');
//             c.classList.add('glass-panel', 'border-outline-variant/30');
//             const checkIcon = c.querySelector('.material-symbols-outlined');
//             if (checkIcon && checkIcon.textContent === 'check_circle') {
//                 checkIcon.textContent = 'radio_button_unchecked';
//                 checkIcon.classList.remove('text-primary');
//                 checkIcon.classList.add('text-outline');
//             }
//         });

//         card.classList.add('active', 'ai-glow', 'bg-surface-variant/60', 'border-primary-container/60');
//         card.classList.remove('glass-panel');
//         const icon = card.querySelector('.material-symbols-outlined');
//         if (icon && (icon.textContent === 'radio_button_unchecked' || icon.textContent === 'lock')) {
//             icon.textContent = 'check_circle';
//             icon.classList.add('text-primary');
//             icon.classList.remove('text-outline');
//         }

//         const contextName = card.getAttribute('data-context');
//         if (contextName && activeContextPill) {
//             activeContextPill.innerHTML = `
//                         <span class="w-1.5 h-1.5 rounded-full bg-primary-container animate-pulse"></span>
//                         Context: ${contextName}
//                     `;

//             // Add system notice in chat
//             appendSystemMessage(`Switched active AI context to: <strong>${contextName}</strong>`);
//         }
//     });
// });

// 3. Module Filter Tabs & Top Mode Switcher Sync
const filterTabs = document.querySelectorAll('.filter-tab');
const topModeBtns = document.querySelectorAll('.view-mode-btn');

function applyFilter(filterType) {
    filterTabs.forEach(t => {
        const match = t.getAttribute('data-filter') === filterType;
        t.classList.toggle('bg-primary-container/20', match);
        t.classList.toggle('text-primary', match);
        t.classList.toggle('border', match);
        t.classList.toggle('border-primary-container/30', match);
        t.classList.toggle('text-on-surface-variant', !match);
    });

    topModeBtns.forEach(t => {
        const match = t.getAttribute('data-filter') === filterType;
        t.classList.toggle('bg-primary-container/20', match);
        t.classList.toggle('text-primary', match);
        t.classList.toggle('border', match);
        t.classList.toggle('border-primary-container/30', match);
        t.classList.toggle('text-on-surface-variant', !match);
    });

    moduleCards.forEach(card => {
        const cardType = card.getAttribute('data-type');
        if (filterType === 'all' || cardType === filterType) {
            card.style.display = 'block';
        } else {
            card.style.display = 'none';
        }
    });
}

filterTabs.forEach(tab => {
    tab.addEventListener('click', () => {
        applyFilter(tab.getAttribute('data-filter') || 'all');
    });
});

topModeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        applyFilter(btn.getAttribute('data-filter') || 'all');
    });
});

// 4. Quick Chips & Prompt Buttons
document.querySelectorAll('.quick-chip, .prompt-reply-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const prompt = btn.getAttribute('data-prompt') || btn.textContent.trim().replace(/^⚡|📐|❓|🗂️\s*/, '');
        handleUserSubmit(prompt);
    });
});

// 5. Chat Submission & AI Simulation
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');

chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = chatInput.value.trim();
    if (text) {
        handleUserSubmit(text);
        chatInput.value = '';
    }
});

function handleUserSubmit(messageText) {
    appendUserMessage(messageText);
    showTypingIndicator();

    setTimeout(() => {
        removeTypingIndicator();
        generateAIResponse(messageText);
    }, 700);
}

function appendUserMessage(text) {
    const userDiv = document.createElement('div');
    userDiv.className = 'flex gap-3 max-w-[92%] md:max-w-[85%] self-end flex-row-reverse';
    userDiv.innerHTML = `
                    <div class="w-7 h-7 rounded-full bg-surface-variant flex-shrink-0 flex items-center justify-center border border-outline-variant mt-0.5 text-on-surface shadow-sm">
                        <span class="material-symbols-outlined text-[15px]">person</span>
                    </div>
                    <div class="bg-primary-container/15 border border-primary-container/35 rounded-2xl rounded-tr-sm p-3.5 text-xs md:text-sm text-on-background leading-relaxed shadow-sm">
                        <p>${escapeHTML(text)}</p>
                    </div>
                `;
    chatStream.appendChild(userDiv);
    chatStream.scrollTop = chatStream.scrollHeight;
}

function appendSystemMessage(htmlContent) {
    const sysDiv = document.createElement('div');
    sysDiv.className = 'flex justify-center my-1';
    sysDiv.innerHTML = `
                    <div class="px-3 py-1 rounded-full bg-surface-container-high/80 border border-outline-variant/30 text-[11px] font-code-sm text-on-surface-variant flex items-center gap-1.5 shadow-sm">
                        <span class="material-symbols-outlined text-[13px] text-primary">sync_alt</span>
                        <span>${htmlContent}</span>
                    </div>
                `;
    chatStream.appendChild(sysDiv);
    chatStream.scrollTop = chatStream.scrollHeight;
}

let typingElement = null;
function showTypingIndicator() {
    if (typingElement) return;
    typingElement = document.createElement('div');
    typingElement.className = 'flex gap-3 max-w-[85%]';
    typingElement.id = 'typing-indicator';
    typingElement.innerHTML = `
                    <div class="w-7 h-7 rounded-full bg-primary-container/20 flex-shrink-0 flex items-center justify-center border border-primary-container/50 mt-0.5 text-primary-container">
                        <span class="material-symbols-outlined text-[15px]">smart_toy</span>
                    </div>
                    <div class="bg-surface-variant/40 border border-outline-variant/30 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5 text-on-surface-variant">
                        <span class="w-1.5 h-1.5 rounded-full bg-primary animate-bounce"></span>
                        <span class="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:0.2s]"></span>
                        <span class="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:0.4s]"></span>
                    </div>
                `;
    chatStream.appendChild(typingElement);
    chatStream.scrollTop = chatStream.scrollHeight;
}

function removeTypingIndicator() {
    if (typingElement) {
        typingElement.remove();
        typingElement = null;
    }
}

function generateAIResponse(query) {
    const aiDiv = document.createElement('div');
    aiDiv.className = 'flex gap-3 max-w-[92%] md:max-w-[85%]';

    let responseHTML = '';
    const lower = query.toLowerCase();

    if (lower.includes('quiz') || lower.includes('question')) {
        responseHTML = `
                        <p class="mb-2 font-medium text-primary">🧠 Quick Knowledge Check:</p>
                        <div class="bg-surface-container-lowest/80 border border-outline-variant/30 rounded-xl p-3 mb-2 space-y-2">
                            <p class="text-xs font-semibold text-on-surface">Q1. Why does ReLU overcome the vanishing gradient problem?</p>
                            <div class="space-y-1 text-xs">
                                <button class="w-full text-left p-2 rounded bg-surface/50 hover:bg-primary-container/20 border border-outline-variant/20 transition-colors">A. Its derivative is constant (1) for positive values.</button>
                                <button class="w-full text-left p-2 rounded bg-surface/50 hover:bg-primary-container/20 border border-outline-variant/20 transition-colors">B. It squashes outputs between 0 and 1.</button>
                                <button class="w-full text-left p-2 rounded bg-surface/50 hover:bg-primary-container/20 border border-outline-variant/20 transition-colors">C. It uses an exponential calculation.</button>
                            </div>
                        </div>
                        <p class="text-[11px] text-on-surface-variant">Click the correct option above to test your recall!</p>
                    `;
    } else if (lower.includes('flashcard')) {
        responseHTML = `
                        <p class="mb-2 font-medium text-primary">🗂️ Generated Flashcards from Current Context:</p>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2 text-xs">
                            <div class="p-2.5 rounded-lg bg-surface/70 border border-primary-container/30">
                                <span class="text-[10px] text-primary block font-code-sm">CARD #1</span>
                                <strong class="text-on-surface">Vanishing Gradient:</strong>
                                <p class="text-on-surface-variant text-[11px] mt-1">When gradients become too small for backpropagation to effectively update early layers.</p>
                            </div>
                            <div class="p-2.5 rounded-lg bg-surface/70 border border-primary-container/30">
                                <span class="text-[10px] text-secondary block font-code-sm">CARD #2</span>
                                <strong class="text-on-surface">He Initialization:</strong>
                                <p class="text-on-surface-variant text-[11px] mt-1">Weight initialization technique optimized specifically for ReLU activation layers.</p>
                            </div>
                        </div>
                    `;
    } else {
        responseHTML = `
                        <p class="mb-2">Here is what the StudyOS Neural Engine analyzed regarding "<strong>${escapeHTML(query)}</strong>":</p>
                        <p class="text-on-surface-variant mb-2 leading-relaxed">
                            In deep feedforward architectures, weight updates are driven by \\(\\Delta w = -\\eta \\frac{\\partial L}{\\partial w}\\). Using our indexed knowledge base, this connects directly to the gradient chain rule step in <strong>Module 02: Backpropagation</strong>.
                        </p>
                        <div class="flex gap-2 mt-2">
                            <button class="px-2.5 py-1 rounded bg-primary-container/20 text-primary border border-primary-container/30 text-xs hover:brightness-110 transition-all">
                                📊 View Graph
                            </button>
                            <button class="px-2.5 py-1 rounded bg-surface-variant/40 text-on-surface-variant border border-outline-variant/30 text-xs hover:text-on-surface transition-all">
                                📝 Save to Notes
                            </button>
                        </div>
                    `;
    }

    aiDiv.innerHTML = `
                    <div class="w-7 h-7 rounded-full bg-primary-container/20 flex-shrink-0 flex items-center justify-center border border-primary-container/50 mt-0.5 text-primary-container shadow-sm">
                        <span class="material-symbols-outlined text-[15px]">smart_toy</span>
                    </div>
                    <div class="bg-surface-variant/40 border border-outline-variant/30 rounded-2xl rounded-tl-sm p-3.5 text-xs md:text-sm text-on-surface leading-relaxed w-full shadow-sm">
                        ${responseHTML}
                    </div>
                `;
    chatStream.appendChild(aiDiv);
    if (window.renderMathInElement) {
        renderMathInElement(aiDiv, {
            delimiters: [
                { left: '$$', right: '$$', display: true },
                { left: '\\(', right: '\\)', display: false }
            ]
        });
    }
    chatStream.scrollTop = chatStream.scrollHeight;
}

// 6. Clear Chat Action
document.getElementById('clear-chat-btn').addEventListener('click', () => {
    if (confirm('Clear the current workspace chat history?')) {
        chatStream.innerHTML = '';
        appendSystemMessage('Chat session reset. Select a module or ask a question to start.');
    }
});

// 7. Fullscreen & Canvas Expand Toggle
const fullscreenBtn = document.getElementById('fullscreen-toggle');
const panelExpandBtn = document.getElementById('panel-expand-btn');
const aiWorkspacePanel = document.getElementById('ai-workspace-panel');

function toggleExpand() {
    aiWorkspacePanel.classList.toggle('fixed');
    aiWorkspacePanel.classList.toggle('inset-2');
    aiWorkspacePanel.classList.toggle('z-50');
    const isExpanded = aiWorkspacePanel.classList.contains('fixed');
    panelExpandBtn.querySelector('.material-symbols-outlined').textContent = isExpanded ? 'close_fullscreen' : 'open_in_full';
}

if (panelExpandBtn) panelExpandBtn.addEventListener('click', toggleExpand);
if (fullscreenBtn) fullscreenBtn.addEventListener('click', () => {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => { });
    } else {
        document.exitFullscreen().catch(() => { });
    }
});

function renderModules(folderId) {
    const items = getItems(folderId);
    folderItemCount(folderId); // Update item count in folder
    const modulesList = document.getElementById('modules-list');
    modulesList.innerHTML = ''; // safe to fully clear here — no "add" button lives inside this container

    document.getElementById('module-count-badge').textContent = `${items.length} Items`;

    if (items.length === 0) {
        modulesList.innerHTML = `<p class="text-xs text-on-surface-variant p-3">No items yet. Click + to add a note.</p>`;
        return;
    }
    let index = 1;
    items.forEach(item => {
        const card = document.createElement('div');
        card.className = "module-card glass-panel border border-outline-variant/30 rounded-xl p-3.5 cursor-pointer hover:border-primary-container/50 hover:bg-surface-container-low transition-all duration-200 group";
        card.dataset.itemId = item.id;
        card.innerHTML = `
            <div class="module-card active bg-surface-variant/60 border border-primary-container/60 rounded-xl p-3.5 cursor-pointer ai-glow relative overflow-hidden transition-all duration-200 group"
                data-context="Perceptrons & Foundations" data-type="notes">
                <div class="absolute left-0 top-0 bottom-0 w-1 bg-primary-container"></div>
                <div class="flex justify-between items-start mb-1.5 pl-1">
                    <h3 class="font-label-md text-xs font-semibold text-on-background group-hover:text-primary transition-colors flex items-center gap-1.5">
                        ${index++}. ${escapeHTML(item.title)}
                    </h3>
                    <span class="material-symbols-outlined text-primary text-[16px]">radio_button_unchecked</span>
                </div>
                <p class="text-[12px] font-code-sm text-on-surface-variant line-clamp-2 pl-1 mb-2.5 leading-relaxed">
                    ${escapeHTML(item.description || "Basic information about the module.")}
                </p>
                <div class="flex items-center justify-between pl-1 text-[11px] font-code-sm text-on-surface-variant/80 border-t border-outline-variant/20 pt-2">
                    <span class="flex items-center gap-1"><span class="material-symbols-outlined text-[13px]">description</span> 3 PDFs</span>
                    <span class="flex items-center gap-1"><span class="material-symbols-outlined text-[13px]">quiz</span> 1 Quiz</span>
                    <span class="text-primary font-medium">Active Context</span>
                </div>
            </div>
        `;
        card.dataset.type = item.type || 'notes';
        modulesList.appendChild(card);
        card.addEventListener('click', () => {
            card.classList.add('active', 'ai-glow', 'bg-surface-variant/60', 'border-primary-container/60');
            card.classList.remove('glass-panel');
            const icon = card.querySelector('.material-symbols-outlined');
            if (icon && (icon.textContent === 'radio_button_unchecked' || icon.textContent === 'lock')) {
                icon.textContent = 'check_circle';
                icon.classList.add('text-primary');
                icon.classList.remove('text-outline');
            }

            document.getElementById('active-context-pill').innerHTML = `
                <span class="w-1.5 h-1.5 rounded-full bg-primary-container animate-pulse"></span>
                Context: ${escapeHTML(item.title)}
            `;
            document.getElementById('chat-stream').innerHTML = '';
            appendSystemMessage(`Context window: <strong>${escapeHTML(item.title)}</strong>`);
        });
    });
}

document.querySelector('[title="Add Material"]').addEventListener('click', () => {
    const title = prompt('Note title:')?.trim();
    if (!title) return;
    const content = prompt('Note content:')?.trim() || '';

    const urlParams = new URLSearchParams(window.location.search);
    const folderId = urlParams.get('id');

    const newItem = {
        id: crypto.randomUUID(),
        folderId,
        type: 'notes',
        title,
        content,
        createdAt: new Date().toISOString()
    };
    const items = getItems(folderId);
    items.push(newItem);
    saveItems(folderId, items);
    saveLastModified(folderId); // Update last modified timestamp for the folder
    renderModules(folderId);
});

function folderItemCount(folderId) {
    const items = getItems(folderId);
    const folders = JSON.parse(localStorage.getItem('folders')) || {};
    const userFolders = folders[JSON.parse(localStorage.getItem('currentUser')).email] || [];
    const folder = userFolders.find(f => f.id === folderId);
    folder.itemCount = (items.length || 0);
    localStorage.setItem('folders', JSON.stringify(folders));
    return items.length;
}

function saveLastModified(folderId) {
    const folders = JSON.parse(localStorage.getItem('folders')) || {};
    const userFolders = folders[JSON.parse(localStorage.getItem('currentUser')).email] || [];
    const folder = userFolders.find(f => f.id === folderId);
    if (folder) {
        folder.lastModified = new Date().toISOString();
        localStorage.setItem('folders', JSON.stringify(folders));
    }
}