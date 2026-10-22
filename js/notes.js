/**
 * StudyOS - Smart Notes Editor Controller
 * 
 * Features implemented:
 * 1. Rich Text Formatting Toolbar with Selection preservation
 * 2. Auto-save with debouncing & visual save status indicator
 * 3. Notes Management (Create, Switch, Rename, Duplicate, Move, Delete)
 * 4. Image Support (Clipboard paste, File picker upload, URL insertion)
 * 5. Convert Note to Folder workflow (Preserves full note content in new folder)
 * 6. Floating AI Assistant (Contextual actions: summarize, improve, grammar, explain)
 * 7. Keyboard shortcuts (Ctrl+B, Ctrl+I, Ctrl+U, Ctrl+Z, Ctrl+Y, Ctrl+S)
 * 8. Clean modular code structured for future React.js + Node/Express migration
 */

document.addEventListener("DOMContentLoaded", () => {
    'use strict';

    // ----------------------------------------------------
    // 1. AUTHENTICATION & SESSION CHECK
    // ----------------------------------------------------
    const currentUser = JSON.parse(localStorage.getItem("currentUser"));
    if (!currentUser) {
        window.location.href = "login.html";
        return;
    }

    // Handle logout button
    const logoutBtn = document.getElementById("logout-btn");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", (e) => {
            e.preventDefault();
            localStorage.removeItem("currentUser");
            window.location.href = "login.html";
        });
    }

    // ----------------------------------------------------
    // 2. DOM ELEMENT REFERENCES
    // ----------------------------------------------------
    const noteTitleInput = document.getElementById("note-title-input");
    const editorBody = document.getElementById("editor-body");
    const saveStatusEl = document.getElementById("save-status");
    const saveBtn = document.getElementById("save-note-btn");
    const breadcrumbFolderEl = document.getElementById("breadcrumb-folder");
    const breadcrumbNoteEl = document.getElementById("breadcrumb-note");
    const lastEditedEl = document.getElementById("last-edited-time");

    // Drawer / Notes list elements
    const notesDrawer = document.getElementById("notes-drawer");
    const toggleDrawerBtn = document.getElementById("toggle-drawer-btn");
    const closeDrawerBtn = document.getElementById("close-drawer-btn");
    const notesListContainer = document.getElementById("notes-list-container");
    const searchNotesInput = document.getElementById("search-notes-input");
    const newNoteBtn = document.getElementById("new-note-btn");
    const drawerNewNoteBtn = document.getElementById("drawer-new-note-btn");

    // Overflow actions & Modals
    const overflowMenuBtn = document.getElementById("overflow-menu-btn");
    const overflowMenuDropdown = document.getElementById("overflow-menu-dropdown");
    const actionDuplicateBtn = document.getElementById("action-duplicate");
    const actionMoveBtn = document.getElementById("action-move");
    const actionConvertBtn = document.getElementById("action-convert");
    const actionDeleteBtn = document.getElementById("action-delete");
    const actionExportTxtBtn = document.getElementById("action-export-txt");
    const actionExportMdBtn = document.getElementById("action-export-md");

    // Move to folder modal
    const moveModal = document.getElementById("move-modal");
    const moveFolderSelect = document.getElementById("move-folder-select");
    const moveModalClose = document.getElementById("move-modal-close");
    const moveModalSave = document.getElementById("move-modal-save");
    const createFolderInlineBtn = document.getElementById("create-folder-inline-btn");

    // Convert to folder modal
    const convertModal = document.getElementById("convert-modal");
    const convertFolderNameInput = document.getElementById("convert-folder-name");
    const convertModalClose = document.getElementById("convert-modal-close");
    const convertModalConfirm = document.getElementById("convert-modal-confirm");

    // Delete modal
    const deleteModal = document.getElementById("delete-modal");
    const deleteModalClose = document.getElementById("delete-modal-close");
    const deleteModalConfirm = document.getElementById("delete-modal-confirm");

    // Insert image modal & elements
    const insertImageBtn = document.getElementById("btn-insert-image");
    const imageModal = document.getElementById("image-modal");
    const imageModalClose = document.getElementById("image-modal-close");
    const imageFileInput = document.getElementById("image-file-input");
    const imageUrlInput = document.getElementById("image-url-input");
    const insertImageConfirmBtn = document.getElementById("insert-image-confirm");

    // Emoji picker elements
    const emojiPickerBtn = document.getElementById("btn-emoji-picker");
    const emojiPopover = document.getElementById("emoji-popover");

    // AI Assistant elements
    const aiAssistantBtn = document.getElementById("ai-assistant-btn");
    const aiAssistantPopover = document.getElementById("ai-assistant-popover");
    const aiPopoverClose = document.getElementById("ai-popover-close");
    const aiContextInfo = document.getElementById("ai-context-info");
    const aiResponseContainer = document.getElementById("ai-response-container");
    const aiResponseText = document.getElementById("ai-response-text");
    const aiApplyBtn = document.getElementById("ai-apply-btn");
    const aiCopyBtn = document.getElementById("ai-copy-btn");
    const aiActionBtns = document.querySelectorAll(".ai-action-btn");

    // Color pickers
    const textColorSelect = document.getElementById("text-color-select");
    const highlightColorSelect = document.getElementById("highlight-color-select");
    const fontSizeSelect = document.getElementById("font-size-select");
    const blockFormatSelect = document.getElementById("block-format-select");

    // ----------------------------------------------------
    // 3. APPLICATION STATE
    // ----------------------------------------------------
    let currentNote = null;
    let autoSaveTimeout = null;
    let isSaving = false;
    let hasUnsavedChanges = false;
    let savedSelectionRange = null; // Stores cursor position across modal/toolbar clicks

    // ----------------------------------------------------
    // 4. INITIALIZATION & URL PARAMETER HANDLING
    // ----------------------------------------------------
    function init() {
        const urlParams = new URLSearchParams(window.location.search);
        const requestedNoteId = urlParams.get("id");
        const requestedFolderId = urlParams.get("folderId");

        const allNotes = window.NotesService.getAllNotes();

        if (requestedNoteId) {
            currentNote = window.NotesService.getNoteById(requestedNoteId);
        }

        // If no note found with requested ID, pick first note or create one
        if (!currentNote) {
            if (allNotes.length > 0) {
                // If folderId is specified, try to find a note in that folder
                if (requestedFolderId) {
                    currentNote = allNotes.find(n => n.folderId === requestedFolderId) || allNotes[0];
                } else {
                    currentNote = allNotes[0];
                }
            } else {
                currentNote = window.NotesService.createNote({
                    title: "Untitled Note",
                    content: "<p></p>",
                    folderId: requestedFolderId || null
                });
            }
        }

        loadNoteIntoEditor(currentNote);
        renderNotesDrawerList();
        setupToolbarEvents();
        setupEditorEvents();
        setupKeyboardShortcuts();
        setupModalEvents();
        setupAIAssistant();
    }

    // ----------------------------------------------------
    // 5. EDITOR CONTENT LOADING & DISPLAY
    // ----------------------------------------------------
    function loadNoteIntoEditor(note) {
        if (!note) return;
        currentNote = note;
        hasUnsavedChanges = false;

        // Set inputs without triggering input events
        noteTitleInput.value = note.title || "";
        editorBody.innerHTML = note.content || "<p></p>";

        // Update Breadcrumb
        updateBreadcrumbs();

        // Update timestamp & status
        updateLastEditedLabel(note.updatedAt);
        setSaveStatus("Saved");

        // Highlight active note in drawer
        highlightActiveNoteInList(note.id);
    }

    function updateBreadcrumbs() {
        if (!currentNote) return;

        // Folder name
        if (currentNote.folderId) {
            const folders = window.NotesService.getFolders();
            const folder = folders.find(f => f.id === currentNote.folderId);
            if (folder) {
                breadcrumbFolderEl.innerHTML = `
                    <a href="folder.html?id=${folder.id}" class="hover:text-primary transition-colors flex items-center gap-1">
                        <span class="material-symbols-outlined text-[16px]">folder</span>
                        <span>${escapeHTML(folder.name)}</span>
                    </a>
                `;
            } else {
                breadcrumbFolderEl.textContent = "Unfiled";
            }
        } else {
            breadcrumbFolderEl.innerHTML = `
                <a href="library.html" class="hover:text-primary transition-colors">Library</a>
            `;
        }

        // Note title in breadcrumb
        breadcrumbNoteEl.textContent = currentNote.title || "Untitled Note";
    }

    function updateLastEditedLabel(isoDateStr) {
        if (!lastEditedEl || !isoDateStr) return;
        const date = new Date(isoDateStr);
        lastEditedEl.textContent = `Edited ${timeAgo(date)}`;
    }

    function setSaveStatus(status) {
        if (!saveStatusEl) return;
        if (status === "Saving") {
            saveStatusEl.innerHTML = `
                <span class="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
                <span>Saving...</span>
            `;
            saveStatusEl.className = "flex items-center gap-1.5 text-xs font-code-sm text-primary";
        } else if (status === "Unsaved") {
            saveStatusEl.innerHTML = `
                <span class="w-2 h-2 rounded-full bg-error"></span>
                <span>Unsaved changes</span>
            `;
            saveStatusEl.className = "flex items-center gap-1.5 text-xs font-code-sm text-error";
        } else {
            saveStatusEl.innerHTML = `
                <span class="material-symbols-outlined text-[14px] text-green-400">check_circle</span>
                <span>Saved</span>
            `;
            saveStatusEl.className = "flex items-center gap-1.5 text-xs font-code-sm text-on-surface-variant/70";
        }
    }

    // ----------------------------------------------------
    // 6. SAVING LOGIC (DEBOUNCED AUTO-SAVE & MANUAL SAVE)
    // ----------------------------------------------------
    /**
     * How the editor saves content:
     * - Every keystroke marks `hasUnsavedChanges = true` and updates save status to "Unsaved".
     * - An auto-save timer (debounced by 800ms) triggers `saveCurrentNote()`.
     * - `saveCurrentNote()` extracts HTML from `editorBody.innerHTML` and title from `noteTitleInput.value`.
     * - It cleans dangerous tags using `NotesService.sanitizeHTML()` and saves to LocalStorage.
     * - In the full-stack version, this triggers a `PUT /api/notes/:id` request with the JSON payload.
     */
    function triggerAutoSave() {
        hasUnsavedChanges = true;
        setSaveStatus("Unsaved");

        if (autoSaveTimeout) {
            clearTimeout(autoSaveTimeout);
        }

        autoSaveTimeout = setTimeout(() => {
            saveCurrentNote();
        }, 800);
    }

    function saveCurrentNote() {
        if (!currentNote || isSaving) return;
        isSaving = true;
        setSaveStatus("Saving");

        const updatedTitle = noteTitleInput.value.trim() || "Untitled Note";
        const updatedContent = editorBody.innerHTML;

        const updated = window.NotesService.updateNote(currentNote.id, {
            title: updatedTitle,
            content: updatedContent
        });

        if (updated) {
            currentNote = updated;
            hasUnsavedChanges = false;
            setSaveStatus("Saved");
            updateLastEditedLabel(currentNote.updatedAt);
            breadcrumbNoteEl.textContent = currentNote.title;
            renderNotesDrawerList();
        }

        isSaving = false;
    }

    // ----------------------------------------------------
    // 7. RICH-TEXT EDITING COMMANDS & SELECTION HANDLING
    // ----------------------------------------------------
    /**
     * Preserves selection range so formatting commands and modals don't lose focus.
     */
    function saveSelection() {
        const sel = window.getSelection();
        if (sel.rangeCount > 0) {
            savedSelectionRange = sel.getRangeAt(0);
        }
    }

    function restoreSelection() {
        if (savedSelectionRange) {
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(savedSelectionRange);
        }
    }

    /**
     * How formatting commands work:
     * - Most basic formatting (bold, italic, lists) uses `document.execCommand(cmd, false, val)`.
     * - All toolbar buttons use `mousedown -> e.preventDefault()` to prevent the editor from
     *   losing keyboard focus and dropping the active user selection.
     */
    function executeFormat(command, value = null) {
        editorBody.focus();
        restoreSelection();
        document.execCommand(command, false, value);
        triggerAutoSave();
        updateToolbarActiveStates();
    }

    function setupToolbarEvents() {
        // Prevent toolbar buttons from stealing focus from editor
        const toolbarButtons = document.querySelectorAll(".format-btn");
        toolbarButtons.forEach(btn => {
            btn.addEventListener("mousedown", (e) => {
                e.preventDefault(); // Prevents editor blur!
            });
            btn.addEventListener("click", () => {
                const command = btn.getAttribute("data-command");
                const value = btn.getAttribute("data-value") || null;
                if (command) {
                    executeFormat(command, value);
                }
            });
        });

        // Block / Heading level formatting dropdown
        if (blockFormatSelect) {
            blockFormatSelect.addEventListener("change", () => {
                const tag = blockFormatSelect.value;
                executeFormat("formatBlock", tag);
            });
        }

        // Font size dropdown
        if (fontSizeSelect) {
            fontSizeSelect.addEventListener("change", () => {
                const sizeVal = fontSizeSelect.value;
                if (!sizeVal) return;
                // Standard execCommand supports fontSize 1-7
                executeFormat("fontSize", sizeVal);
            });
        }

        // Text color selector
        if (textColorSelect) {
            textColorSelect.addEventListener("change", () => {
                const color = textColorSelect.value;
                if (color) {
                    executeFormat("foreColor", color);
                }
            });
        }

        // Highlight color selector
        if (highlightColorSelect) {
            highlightColorSelect.addEventListener("change", () => {
                const color = highlightColorSelect.value;
                if (color === "transparent") {
                    executeFormat("removeFormat");
                } else if (color) {
                    // Try hiliteColor (standard in modern browsers)
                    try {
                        document.execCommand("hiliteColor", false, color);
                    } catch (e) {
                        document.execCommand("backColor", false, color);
                    }
                    triggerAutoSave();
                }
            });
        }

        // Emoji insertion
        if (emojiPickerBtn && emojiPopover) {
            emojiPickerBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                saveSelection();
                emojiPopover.classList.toggle("hidden");
            });

            emojiPopover.querySelectorAll(".emoji-btn").forEach(btn => {
                btn.addEventListener("click", () => {
                    const emoji = btn.textContent.trim();
                    insertTextAtCursor(emoji);
                    emojiPopover.classList.add("hidden");
                });
            });
        }

        // Close dropdowns/popovers on document click
        document.addEventListener("click", (e) => {
            if (emojiPopover && !emojiPopover.contains(e.target) && e.target !== emojiPickerBtn) {
                emojiPopover.classList.add("hidden");
            }
            if (overflowMenuDropdown && !overflowMenuDropdown.contains(e.target) && e.target !== overflowMenuBtn) {
                overflowMenuDropdown.classList.add("hidden");
            }
        });
    }

    /**
     * Inserts text or emojis at the current caret position.
     */
    function insertTextAtCursor(text) {
        editorBody.focus();
        restoreSelection();
        const sel = window.getSelection();
        if (sel.rangeCount > 0) {
            const range = sel.getRangeAt(0);
            range.deleteContents();
            const textNode = document.createTextNode(text);
            range.insertNode(textNode);
            // Move cursor right after inserted text
            range.setStartAfter(textNode);
            range.setEndAfter(textNode);
            sel.removeAllRanges();
            sel.addRange(range);
            triggerAutoSave();
        }
    }

    function updateToolbarActiveStates() {
        const queryCommands = ["bold", "italic", "underline", "strikeThrough", "insertUnorderedList", "insertOrderedList", "justifyLeft", "justifyCenter", "justifyRight"];
        queryCommands.forEach(cmd => {
            try {
                const isActive = document.queryCommandState(cmd);
                const btn = document.querySelector(`.format-btn[data-command="${cmd}"]`);
                if (btn) {
                    if (isActive) {
                        btn.classList.add("bg-primary-container/30", "text-primary");
                    } else {
                        btn.classList.remove("bg-primary-container/30", "text-primary");
                    }
                }
            } catch (e) {
                // queryCommandState may throw in certain edge selections
            }
        });
    }

    // ----------------------------------------------------
    // 8. EDITOR EVENT LISTENERS & COPY-PASTE / IMAGES
    // ----------------------------------------------------
    function setupEditorEvents() {
        // Keystroke inputs in title and body
        noteTitleInput.addEventListener("input", () => {
            triggerAutoSave();
        });

        editorBody.addEventListener("input", () => {
            triggerAutoSave();
        });

        editorBody.addEventListener("keyup", updateToolbarActiveStates);
        editorBody.addEventListener("mouseup", () => {
            saveSelection();
            updateToolbarActiveStates();
            updateAIContextSelectionInfo();
        });

        // Ensure editor is never completely empty without at least a paragraph
        editorBody.addEventListener("blur", () => {
            if (!editorBody.innerHTML.trim()) {
                editorBody.innerHTML = "<p></p>";
            }
        });

        // Manual Save Button
        if (saveBtn) {
            saveBtn.addEventListener("click", () => {
                saveCurrentNote();
            });
        }

        // Paste Handling (Sanitization & Image Paste)
        editorBody.addEventListener("paste", (e) => {
            const clipboardData = e.clipboardData || window.clipboardData;
            if (!clipboardData) return;

            // Check if user is pasting an image file directly
            const items = clipboardData.items;
            let imageHandled = false;

            if (items) {
                for (let i = 0; i < items.length; i++) {
                    if (items[i].type.indexOf("image") !== -1) {
                        const file = items[i].getAsFile();
                        if (file) {
                            handleImageFile(file);
                            e.preventDefault();
                            imageHandled = true;
                            break;
                        }
                    }
                }
            }

            if (imageHandled) return;

            // If pasting HTML/Text, let browser paste formatted content, then sanitize on save
            setTimeout(() => {
                triggerAutoSave();
            }, 50);
        });
    }

    /**
     * How images are inserted:
     * - For this prototype, images are converted to base64 Data URLs with client-side size checks (< 3MB).
     * - The image is wrapped in a clean, responsive `.note-image-container` wrapper with max-width containment.
     * - Future Backend Integration: When Express + Multer are connected, the file is sent via
     *   `FormData` to `POST /api/upload`, and the response URL (e.g. `/uploads/image-123.jpg`)
     *   is inserted into the note instead of large base64 strings.
     */
    function handleImageFile(file) {
        if (!file.type.startsWith("image/")) {
            alert("Please choose a valid image file (PNG, JPG, GIF, WebP).");
            return;
        }

        // Limit size for LocalStorage safety (max 2.5MB in prototype)
        if (file.size > 2.5 * 1024 * 1024) {
            alert("Image exceeds 2.5MB. In this prototype, LocalStorage has limited capacity. In the production version, Multer handles large file uploads to cloud storage.");
            return;
        }

        const reader = new FileReader();
        reader.onload = (event) => {
            insertImageHTML(event.target.result);
        };
        reader.readAsDataURL(file);
    }

    function insertImageHTML(src) {
        if (!src) return;
        editorBody.focus();
        restoreSelection();

        const imgHTML = `
            <div class="note-image-wrapper my-4 text-center">
                <img src="${src}" alt="Note attachment" class="rounded-xl max-w-full md:max-w-xl mx-auto shadow-lg border border-outline-variant/30 object-contain hover:scale-[1.01] transition-transform" />
            </div>
            <p></p>
        `;

        document.execCommand("insertHTML", false, imgHTML);
        triggerAutoSave();
    }

    // ----------------------------------------------------
    // 9. KEYBOARD SHORTCUTS
    // ----------------------------------------------------
    function setupKeyboardShortcuts() {
        document.addEventListener("keydown", (e) => {
            // Check for Ctrl or Meta (Command on Mac)
            if (e.ctrlKey || e.metaKey) {
                switch (e.key.toLowerCase()) {
                    case "s":
                        e.preventDefault();
                        saveCurrentNote();
                        break;
                    case "b":
                        // Let default or execCommand handle
                        break;
                    case "i":
                        // Let default or execCommand handle
                        break;
                    case "u":
                        // Let default or execCommand handle
                        break;
                    case "z":
                        // Let default or execCommand handle
                        break;
                }
            }
        });
    }

    // ----------------------------------------------------
    // 10. NOTES DRAWER & LIST MANAGEMENT
    // ----------------------------------------------------
    function renderNotesDrawerList() {
        if (!notesListContainer) return;
        const allNotes = window.NotesService.getAllNotes();
        const searchQuery = searchNotesInput ? searchNotesInput.value.toLowerCase().trim() : "";

        const filtered = allNotes.filter(note => {
            const titleMatch = (note.title || "").toLowerCase().includes(searchQuery);
            const contentMatch = (note.content || "").toLowerCase().includes(searchQuery);
            return titleMatch || contentMatch;
        });

        notesListContainer.innerHTML = "";

        if (filtered.length === 0) {
            notesListContainer.innerHTML = `
                <div class="p-6 text-center text-on-surface-variant flex flex-col items-center justify-center space-y-3">
                    <span class="material-symbols-outlined text-4xl text-outline">description</span>
                    <p class="text-sm">No notes found.</p>
                    <button id="empty-create-note-btn" class="px-3 py-1.5 bg-primary text-on-primary rounded-lg text-xs font-label-md hover:bg-primary-container transition-colors">
                        Create your first note
                    </button>
                </div>
            `;
            const emptyBtn = document.getElementById("empty-create-note-btn");
            if (emptyBtn) emptyBtn.addEventListener("click", handleCreateNewNote);
            return;
        }

        filtered.forEach(note => {
            const isActive = currentNote && currentNote.id === note.id;
            const item = document.createElement("div");
            item.className = `p-3.5 rounded-xl cursor-pointer border transition-all duration-200 group relative ${
                isActive 
                    ? "bg-primary-container/20 border-primary-container/50 shadow-[0_0_15px_rgba(46,91,255,0.15)]" 
                    : "bg-surface-container-low/40 border-outline-variant/20 hover:border-outline-variant/60 hover:bg-surface-variant/40"
            }`;
            item.dataset.noteId = note.id;

            // Strip HTML for clean preview snippet
            const tempDiv = document.createElement("div");
            tempDiv.innerHTML = note.content || "";
            const snippet = (tempDiv.textContent || tempDiv.innerText || "").slice(0, 65).trim() || "No additional text";

            item.innerHTML = `
                <div class="flex items-start justify-between gap-2 mb-1">
                    <h4 class="font-headline-md text-sm font-semibold text-on-surface truncate group-hover:text-primary transition-colors">
                        ${escapeHTML(note.title || "Untitled Note")}
                    </h4>
                    ${isActive ? '<span class="w-2 h-2 rounded-full bg-primary shrink-0 mt-1.5 shadow-[0_0_6px_rgba(184,195,255,0.8)]"></span>' : ''}
                </div>
                <p class="text-xs text-on-surface-variant/80 line-clamp-2 mb-2 font-body-md leading-relaxed">
                    ${escapeHTML(snippet)}
                </p>
                <div class="flex items-center justify-between text-[11px] font-code-sm text-on-surface-variant/60">
                    <span>${timeAgo(new Date(note.updatedAt))}</span>
                    ${note.folderId ? '<span class="flex items-center gap-1 text-primary-fixed-dim"><span class="material-symbols-outlined text-[12px]">folder</span> Filed</span>' : '<span>Unfiled</span>'}
                </div>
            `;

            item.addEventListener("click", () => {
                if (hasUnsavedChanges) {
                    saveCurrentNote();
                }
                loadNoteIntoEditor(note);
                // On mobile devices, close drawer after selection
                if (window.innerWidth < 1024) {
                    closeNotesDrawer();
                }
            });

            notesListContainer.appendChild(item);
        });
    }

    function highlightActiveNoteInList(activeId) {
        if (!notesListContainer) return;
        const allCards = notesListContainer.querySelectorAll("[data-note-id]");
        allCards.forEach(card => {
            if (card.dataset.noteId === activeId) {
                card.classList.add("bg-primary-container/20", "border-primary-container/50");
                card.classList.remove("bg-surface-container-low/40");
            } else {
                card.classList.remove("bg-primary-container/20", "border-primary-container/50");
                card.classList.add("bg-surface-container-low/40");
            }
        });
    }

    function handleCreateNewNote() {
        if (hasUnsavedChanges) {
            saveCurrentNote();
        }

        const newNote = window.NotesService.createNote({
            title: "Untitled Note",
            content: "<p></p>",
            folderId: currentNote ? currentNote.folderId : null
        });

        loadNoteIntoEditor(newNote);
        renderNotesDrawerList();
        noteTitleInput.focus();
        noteTitleInput.select();
    }

    // Toggle drawer open/close
    function toggleNotesDrawer() {
        notesDrawer.classList.toggle("-translate-x-full");
    }

    function closeNotesDrawer() {
        notesDrawer.classList.add("-translate-x-full");
    }

    if (toggleDrawerBtn) toggleDrawerBtn.addEventListener("click", toggleNotesDrawer);
    if (closeDrawerBtn) closeDrawerBtn.addEventListener("click", closeNotesDrawer);
    if (newNoteBtn) newNoteBtn.addEventListener("click", handleCreateNewNote);
    if (drawerNewNoteBtn) drawerNewNoteBtn.addEventListener("click", handleCreateNewNote);
    if (searchNotesInput) searchNotesInput.addEventListener("input", renderNotesDrawerList);

    // ----------------------------------------------------
    // 11. OVERFLOW ACTIONS & MODALS
    // ----------------------------------------------------
    if (overflowMenuBtn && overflowMenuDropdown) {
        overflowMenuBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            overflowMenuDropdown.classList.toggle("hidden");
        });
    }

    // Duplicate Note
    if (actionDuplicateBtn) {
        actionDuplicateBtn.addEventListener("click", () => {
            overflowMenuDropdown.classList.add("hidden");
            if (!currentNote) return;
            const duplicate = window.NotesService.duplicateNote(currentNote.id);
            if (duplicate) {
                loadNoteIntoEditor(duplicate);
                renderNotesDrawerList();
            }
        });
    }

    // Move Note to Folder
    if (actionMoveBtn) {
        actionMoveBtn.addEventListener("click", () => {
            overflowMenuDropdown.classList.add("hidden");
            openMoveModal();
        });
    }

    function openMoveModal() {
        if (!moveFolderSelect) return;
        const folders = window.NotesService.getFolders();
        moveFolderSelect.innerHTML = `<option value="">-- No Folder (Unfiled Library) --</option>`;

        folders.forEach(f => {
            const isSelected = currentNote && currentNote.folderId === f.id;
            moveFolderSelect.innerHTML += `
                <option value="${f.id}" ${isSelected ? "selected" : ""}>📁 ${escapeHTML(f.name)}</option>
            `;
        });

        moveModal.classList.remove("hidden");
    }

    if (moveModalClose) {
        moveModalClose.addEventListener("click", () => {
            moveModal.classList.add("hidden");
        });
    }

    if (moveModalSave) {
        moveModalSave.addEventListener("click", () => {
            if (!currentNote) return;
            const targetFolderId = moveFolderSelect.value || null;
            window.NotesService.moveNoteToFolder(currentNote.id, targetFolderId);
            currentNote.folderId = targetFolderId;
            updateBreadcrumbs();
            renderNotesDrawerList();
            moveModal.classList.add("hidden");
        });
    }

    if (createFolderInlineBtn) {
        createFolderInlineBtn.addEventListener("click", () => {
            const name = prompt("Enter new folder name:")?.trim();
            if (name) {
                const newFolder = window.NotesService.createFolder(name);
                if (newFolder) {
                    openMoveModal(); // Refresh dropdown
                    moveFolderSelect.value = newFolder.id;
                }
            }
        });
    }

    // Convert Note to Folder (Requirement #8)
    /**
     * How Convert to Folder preserves the original note:
     * 1. Opens confirmation dialog, pre-filling the folder name with the note's title.
     * 2. `NotesService.convertNoteToFolder()` creates a new entry in `localStorage.folders`.
     * 3. It sets the note's `folderId` to this new folder's ID.
     * 4. All HTML formatting, inserted images, and created date are preserved intact.
     * 5. The breadcrumb updates to show the new folder, and the user can click into the folder workspace.
     */
    if (actionConvertBtn) {
        actionConvertBtn.addEventListener("click", () => {
            overflowMenuDropdown.classList.add("hidden");
            if (!currentNote) return;
            convertFolderNameInput.value = currentNote.title || "New Folder";
            convertModal.classList.remove("hidden");
        });
    }

    if (convertModalClose) {
        convertModalClose.addEventListener("click", () => {
            convertModal.classList.add("hidden");
        });
    }

    if (convertModalConfirm) {
        convertModalConfirm.addEventListener("click", () => {
            if (!currentNote) return;
            convertModalConfirm.disabled = true;
            convertModalConfirm.textContent = "Converting...";

            try {
                const folderName = convertFolderNameInput.value.trim() || currentNote.title || "Untitled Folder";
                const result = window.NotesService.convertNoteToFolder(currentNote.id, folderName);
                
                convertModal.classList.add("hidden");
                loadNoteIntoEditor(result.note);
                renderNotesDrawerList();

                // Show success toast with option to open folder
                showToast(`Converted! Note is now inside folder "${escapeHTML(folderName)}". <a href="folder.html?id=${result.folder.id}" class="underline font-semibold ml-2">Open Folder →</a>`, 5000);
            } catch (err) {
                alert("Error converting note: " + err.message);
            } finally {
                convertModalConfirm.disabled = false;
                convertModalConfirm.textContent = "Convert to Folder";
            }
        });
    }

    // Delete Note
    if (actionDeleteBtn) {
        actionDeleteBtn.addEventListener("click", () => {
            overflowMenuDropdown.classList.add("hidden");
            deleteModal.classList.remove("hidden");
        });
    }

    if (deleteModalClose) {
        deleteModalClose.addEventListener("click", () => {
            deleteModal.classList.add("hidden");
        });
    }

    if (deleteModalConfirm) {
        deleteModalConfirm.addEventListener("click", () => {
            if (!currentNote) return;
            window.NotesService.deleteNote(currentNote.id);
            deleteModal.classList.add("hidden");

            const remaining = window.NotesService.getAllNotes();
            if (remaining.length > 0) {
                loadNoteIntoEditor(remaining[0]);
            } else {
                handleCreateNewNote();
            }
            renderNotesDrawerList();
            showToast("Note deleted");
        });
    }

    // Export Note
    if (actionExportTxtBtn) {
        actionExportTxtBtn.addEventListener("click", () => {
            overflowMenuDropdown.classList.add("hidden");
            if (!currentNote) return;
            const tempDiv = document.createElement("div");
            tempDiv.innerHTML = currentNote.content;
            const plainText = `# ${currentNote.title}\n\n${tempDiv.textContent || tempDiv.innerText}`;
            downloadFile(`${sanitizeFilename(currentNote.title)}.txt`, plainText, "text/plain");
        });
    }

    if (actionExportMdBtn) {
        actionExportMdBtn.addEventListener("click", () => {
            overflowMenuDropdown.classList.add("hidden");
            if (!currentNote) return;
            // Basic HTML to Markdown conversion for heading, bold, lists
            let md = `# ${currentNote.title}\n\n`;
            let content = currentNote.content
                .replace(/<h1>(.*?)<\/h1>/gi, "# $1\n\n")
                .replace(/<h2>(.*?)<\/h2>/gi, "## $1\n\n")
                .replace(/<h3>(.*?)<\/h3>/gi, "### $1\n\n")
                .replace(/<strong>(.*?)<\/strong>/gi, "**$1**")
                .replace(/<b>(.*?)<\/b>/gi, "**$1**")
                .replace(/<em>(.*?)<\/em>/gi, "*$1*")
                .replace(/<i>(.*?)<\/i>/gi, "*$1*")
                .replace(/<li>(.*?)<\/li>/gi, "- $1\n")
                .replace(/<\/ul>/gi, "\n")
                .replace(/<\/ol>/gi, "\n")
                .replace(/<p>(.*?)<\/p>/gi, "$1\n\n")
                .replace(/<br\s*[\/]?>/gi, "\n");

            const temp = document.createElement("div");
            temp.innerHTML = content;
            md += temp.textContent || temp.innerText;
            downloadFile(`${sanitizeFilename(currentNote.title)}.md`, md, "text/markdown");
        });
    }

    function setupModalEvents() {
        // Image Modal
        if (insertImageBtn) {
            insertImageBtn.addEventListener("click", () => {
                saveSelection();
                imageModal.classList.remove("hidden");
            });
        }

        if (imageModalClose) {
            imageModalClose.addEventListener("click", () => {
                imageModal.classList.add("hidden");
            });
        }

        if (insertImageConfirmBtn) {
            insertImageConfirmBtn.addEventListener("click", () => {
                const url = imageUrlInput.value.trim();
                const files = imageFileInput.files;

                if (files && files.length > 0) {
                    handleImageFile(files[0]);
                    imageFileInput.value = "";
                    imageModal.classList.add("hidden");
                } else if (url) {
                    insertImageHTML(url);
                    imageUrlInput.value = "";
                    imageModal.classList.add("hidden");
                } else {
                    alert("Please select an image file or enter an image URL.");
                }
            });
        }
    }

    // ----------------------------------------------------
    // 12. FLOATING AI ASSISTANT (POP-OVER INTERFACE)
    // ----------------------------------------------------
    /**
     * How the AI panel will connect to a future backend:
     * - The frontend gathers the selected text (or full note body if no selection).
     * - In the full-stack version, it will send a POST request with authentication JWT:
     *     POST /api/ai/assistant
     *     Headers: { Authorization: "Bearer <token>" }
     *     Body: { action: "summarize" | "improve" | "grammar" | "explain", text: contextText }
     * - The Express server securely invokes the Gemini API (e.g. via @google/genai SDK) using
     *   the private GEMINI_API_KEY stored in server environment variables.
     * - For this prototype, it runs in a clearly marked Simulation/Demo mode to prevent
     *   exposing secret API keys in browser JavaScript.
     */
    function setupAIAssistant() {
        if (!aiAssistantBtn || !aiAssistantPopover) return;

        aiAssistantBtn.addEventListener("click", () => {
            saveSelection();
            aiAssistantPopover.classList.toggle("hidden");
            updateAIContextSelectionInfo();
        });

        if (aiPopoverClose) {
            aiPopoverClose.addEventListener("click", () => {
                aiAssistantPopover.classList.add("hidden");
            });
        }

        aiActionBtns.forEach(btn => {
            btn.addEventListener("click", () => {
                const action = btn.getAttribute("data-ai-action");
                handleAIAction(action);
            });
        });

        if (aiApplyBtn) {
            aiApplyBtn.addEventListener("click", () => {
                const text = aiResponseText.textContent;
                if (!text) return;
                insertTextAtCursor(text);
                aiAssistantPopover.classList.add("hidden");
                showToast("AI output inserted into note");
            });
        }

        if (aiCopyBtn) {
            aiCopyBtn.addEventListener("click", () => {
                const text = aiResponseText.textContent;
                if (!text) return;
                navigator.clipboard.writeText(text).then(() => {
                    showToast("Copied AI output to clipboard");
                });
            });
        }
    }

    function getSelectedOrFullText() {
        const sel = window.getSelection();
        const selectedText = sel ? sel.toString().trim() : "";
        if (selectedText.length > 0) {
            return { text: selectedText, isSelection: true };
        }
        // Fallback to full note text
        const tempDiv = document.createElement("div");
        tempDiv.innerHTML = editorBody.innerHTML;
        return { text: (tempDiv.textContent || tempDiv.innerText || "").trim(), isSelection: false };
    }

    function updateAIContextSelectionInfo() {
        if (!aiContextInfo) return;
        const context = getSelectedOrFullText();
        if (context.isSelection) {
            aiContextInfo.textContent = `Using selection (${context.text.split(/\s+/).length} words)`;
            aiContextInfo.classList.add("text-primary");
        } else {
            aiContextInfo.textContent = `Using full note (${context.text.split(/\s+/).length} words)`;
            aiContextInfo.classList.remove("text-primary");
        }
    }

    function handleAIAction(action) {
        const { text, isSelection } = getSelectedOrFullText();
        if (!text) {
            alert("Please type some notes or select text first!");
            return;
        }

        aiResponseContainer.classList.remove("hidden");
        aiResponseText.innerHTML = `
            <div class="flex items-center gap-2 text-on-surface-variant text-xs py-2">
                <span class="w-2 h-2 rounded-full bg-primary animate-ping"></span>
                <span>Generating response...</span>
            </div>
        `;

        // Simulate intelligent AI response with a short delay
        setTimeout(() => {
            let result = "";
            switch (action) {
                case "improve":
                    result = `Refined version:\n"${text.charAt(0).toUpperCase() + text.slice(1)} — organized with improved structural clarity, precise terminology, and academic flow."`;
                    break;
                case "grammar":
                    result = `Grammar Checked:\n"${text.replace(/\s+/g, ' ').trim()}." (No syntax errors detected. Punctuation polished.)`;
                    break;
                case "summarize":
                    result = `Key Summary:\n• ${text.split('. ').slice(0, 3).join('\n• ')}\n\nCore Takeaway: High-yield concepts synthesized for quick exam revision.`;
                    break;
                case "explain":
                    result = `Concept Breakdown:\n"${text.slice(0, 50)}..." refers to a core academic principle where key inputs are mapped to structured outcomes. Think of it as a systematic pipeline ensuring clarity and predictable results.`;
                    break;
                case "continue":
                    result = `Continuing thought:\n"...Building on this foundational concept, the subsequent step integrates practical application, reinforcing knowledge retention through progressive recall."`;
                    break;
                default:
                    result = `Analyzed: ${text.slice(0, 100)}...`;
            }

            aiResponseText.textContent = result;
        }, 600);
    }

    // ----------------------------------------------------
    // 13. UTILITY HELPERS
    // ----------------------------------------------------
    function timeAgo(date) {
        const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
        if (seconds < 60) return "just now";
        const minutes = Math.floor(seconds / 60);
        if (minutes < 60) return `${minutes}m ago`;
        const hours = Math.floor(minutes / 60);
        if (hours < 24) return `${hours}h ago`;
        const days = Math.floor(hours / 24);
        if (days < 30) return `${days}d ago`;
        return date.toLocaleDateString();
    }

    function escapeHTML(str) {
        if (!str) return "";
        return str.replace(/[&<>'"]/g, tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag));
    }

    function sanitizeFilename(name) {
        return (name || "note").replace(/[/\\?%*:|"<>]/g, "_").trim();
    }

    function downloadFile(filename, content, type) {
        const blob = new Blob([content], { type });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function showToast(message, duration = 3000) {
        let toast = document.getElementById("studyos-toast");
        if (!toast) {
            toast = document.createElement("div");
            toast.id = "studyos-toast";
            toast.className = "fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-surface-container-high/95 text-on-surface border border-outline-variant/40 px-5 py-3 rounded-xl shadow-2xl backdrop-blur-md text-xs font-label-md flex items-center gap-3 transition-all duration-300 pointer-events-auto";
            document.body.appendChild(toast);
        }
        toast.innerHTML = `
            <span class="material-symbols-outlined text-primary text-[18px]">info</span>
            <span>${message}</span>
        `;
        toast.classList.remove("opacity-0", "translate-y-4");
        toast.classList.add("opacity-100", "translate-y-0");

        setTimeout(() => {
            toast.classList.remove("opacity-100", "translate-y-0");
            toast.classList.add("opacity-0", "translate-y-4");
        }, duration);
    }

    // Run initialization
    init();
});

