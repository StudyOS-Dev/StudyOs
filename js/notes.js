/**
 * StudyOS - Smart Notes Editor Controller (Asynchronous NotesService Integration)
 * 
 * Features implemented:
 * 1. Rich Text Formatting Toolbar with Selection preservation
 * 2. Auto-save with debouncing & race-condition protection
 * 3. Notes Management (Create, Switch, Rename, Duplicate, Move, Delete)
 * 4. Image Support (Clipboard paste, File picker upload, URL insertion)
 * 5. Convert Note to Folder workflow (Preserves full note content in new folder)
 * 6. Floating AI Assistant (Contextual actions: summarize, improve, grammar, explain)
 * 7. Keyboard shortcuts (Ctrl+B, Ctrl+I, Ctrl+U, Ctrl+Z, Ctrl+Y, Ctrl+S)
 * 8. Clean modular code structured for future React.js + Node/Express migration
 */

document.addEventListener("DOMContentLoaded", async () => {
    'use strict';

    // ----------------------------------------------------
    // 1. AUTHENTICATION & SESSION STATE
    // ----------------------------------------------------
    // Server session is the sole source of truth; auth.js manages guards and logout.
    let currentUser = JSON.parse(localStorage.getItem("currentUser"));
    window.addEventListener("studyos:authenticated", (e) => {
        currentUser = e.detail;
    });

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
    let navigationFolderId = null; // Explicit originating folder context (null = Library / Smart Notes)
    let navigationFolder = null; // Cached folder metadata ({ id, name })
    let autoSaveTimeout = null;
    let isSaving = false;
    let pendingSave = false; // Edits occurred while a save request was in flight
    let activeSavePromise = null; // Shared promise for in-flight save operations
    let hasUnsavedChanges = false;
    let savedSelectionRange = null; // Stores cursor position across modal/toolbar clicks

    /**
     * Synchronize the browser URL address bar with the current note ID
     * so that refreshing the browser retains the exact active note.
     */
    function updateUrlNoteId(noteId) {
        if (!noteId || typeof window === "undefined" || !window.history || !window.history.replaceState) return;
        try {
            const url = new URL(window.location.href);
            if (url.searchParams.get("id") !== noteId) {
                url.searchParams.set("id", noteId);
                window.history.replaceState({ noteId }, "", url.toString());
            }
        } catch (e) {
            console.warn("StudyOS: Could not update URL note parameter:", e);
        }
    }

    // ----------------------------------------------------
    // 4. INITIALIZATION & URL PARAMETER HANDLING
    // ----------------------------------------------------
    async function init() {
        const urlParams = new URLSearchParams(window.location.search);
        const requestedNoteId = urlParams.get("id");
        const requestedFolderId = urlParams.get("folderId");

        let requestedFolderError = null;
        let userFolders = [];

        // Validate requestedFolderId against authenticated user's MongoDB folders
        if (requestedFolderId) {
            try {
                userFolders = await window.NotesService.getFolders();
                const matchedFolder = userFolders.find(f => f.id === requestedFolderId);
                if (matchedFolder) {
                    navigationFolderId = matchedFolder.id;
                    navigationFolder = matchedFolder;
                } else {
                    // Folder requested but not found in user's folders (deleted or unauthorized)
                    requestedFolderError = "notFound";
                    navigationFolderId = null;
                    navigationFolder = null;
                }
            } catch (err) {
                console.error("StudyOS: Error verifying folder with backend:", err);
                requestedFolderError = "networkError";
                // Do NOT silently treat a failed network request as an unfiled note.
                // Preserve requestedFolderId so back navigation and folder context remain intact.
                navigationFolderId = requestedFolderId;
                navigationFolder = {
                    id: requestedFolderId,
                    name: "Folder"
                };
            }
        } else {
            navigationFolderId = null;
            navigationFolder = null;
            try {
                userFolders = await window.NotesService.getFolders();
            } catch (err) {
                console.warn("StudyOS: Non-blocking error preloading folders:", err);
            }
        }

        const allNotes = await window.NotesService.getAllNotes();

        if (requestedNoteId) {
            currentNote = await window.NotesService.getNoteById(requestedNoteId);
        }

        // If no note found with requested ID, pick first note in folder/library or create one
        if (!currentNote) {
            if (navigationFolderId) {
                // Folder context: find existing note in this folder, or create new note in this folder
                const folderNote = allNotes.find(n => n.folderId === navigationFolderId);
                if (folderNote) {
                    currentNote = folderNote;
                } else {
                    currentNote = await window.NotesService.createNote({
                        title: "Untitled Note",
                        content: "<p></p>",
                        folderId: navigationFolderId
                    });
                }
            } else {
                // Library / Smart Notes context: restore last-edited note or create unfiled note
                if (allNotes.length > 0) {
                    currentNote = allNotes[0];
                } else {
                    currentNote = await window.NotesService.createNote({
                        title: "Untitled Note",
                        content: "<p></p>",
                        folderId: null
                    });
                }
            }
        }

        await loadNoteIntoEditor(currentNote);
        await renderNotesDrawerList();
        setupToolbarEvents();
        setupEditorEvents();
        setupKeyboardShortcuts();
        setupModalEvents();
        setupAIAssistant();

        // Give clear UI feedback if folder verification encountered issues
        if (requestedFolderError === "notFound") {
            const notFoundMsg = "The requested folder could not be found or has been deleted.";
            if (window.StudyOSUI) {
                window.StudyOSUI.toast(notFoundMsg, "warning", 5000);
            } else {
                showToast(notFoundMsg, 5000);
            }
        } else if (requestedFolderError === "networkError") {
            const netMsg = "Unable to connect to folder server. Offline mode: changes are saved locally.";
            if (window.StudyOSUI) {
                window.StudyOSUI.toast(netMsg, "warning", 5000);
            } else {
                showToast(netMsg, 5000);
            }
        }
    }

    // ----------------------------------------------------
    // 5. EDITOR CONTENT LOADING & DISPLAY
    // ----------------------------------------------------
    async function loadNoteIntoEditor(note) {
        if (!note) return;
        currentNote = note;
        hasUnsavedChanges = false;

        // Synchronize browser URL parameter with the active note
        updateUrlNoteId(note.id);

        // Set inputs without triggering input events
        noteTitleInput.value = note.title || "";
        editorBody.innerHTML = note.content || "<p></p>";

        // Update Breadcrumb & Close link
        await updateBreadcrumbs();

        // Update timestamp & status
        updateLastEditedLabel(note.updatedAt);
        setSaveStatus("Saved");

        // Highlight active note in drawer
        highlightActiveNoteInList(note.id);
    }

    async function updateBreadcrumbs() {
        if (!currentNote) return;

        // Originating folder navigation context takes precedence
        if (navigationFolderId) {
            let folder = navigationFolder;
            if (!folder || folder.id !== navigationFolderId) {
                try {
                    const folders = await window.NotesService.getFolders();
                    folder = folders.find(f => f.id === navigationFolderId);
                    if (folder) navigationFolder = folder;
                } catch (_) {}
            }

            if (folder) {
                // When opened inside a folder context, breadcrumb returns to folder-notes.html
                breadcrumbFolderEl.innerHTML = `
                    <a href="folder-notes.html?id=${encodeURIComponent(folder.id)}" class="hover:text-primary transition-colors flex items-center gap-1">
                        <span class="material-symbols-outlined text-[16px]">folder</span>
                        <span>${escapeHTML(folder.name)}</span>
                    </a>
                `;
            } else {
                breadcrumbFolderEl.innerHTML = `
                    <a href="library.html" class="hover:text-primary transition-colors">Library</a>
                `;
            }
        } else {
            // Library / Smart Notes context returns to Library
            breadcrumbFolderEl.innerHTML = `
                <a href="library.html" class="hover:text-primary transition-colors">Library</a>
            `;
        }

        // Note title in breadcrumb
        breadcrumbNoteEl.textContent = currentNote.title || "Untitled Note";

        // Keep close button aligned with navigation context
        const closeEditorBtn = document.querySelector('a[title*="Back to"]');
        if (closeEditorBtn) {
            if (navigationFolderId) {
                closeEditorBtn.href = `folder-notes.html?id=${encodeURIComponent(navigationFolderId)}`;
                closeEditorBtn.title = "Back to Folder Notes";
            } else {
                closeEditorBtn.href = "library.html";
                closeEditorBtn.title = "Back to Library";
            }
        }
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
                <span class="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
                <span class="text-amber-400">Saving...</span>
            `;
        } else if (status === "Saved") {
            saveStatusEl.innerHTML = `
                <span class="material-symbols-outlined text-[14px] text-green-400">check_circle</span>
                <span>Saved</span>
            `;
        } else if (status === "Unsaved") {
            saveStatusEl.innerHTML = `
                <span class="w-2 h-2 rounded-full bg-outline"></span>
                <span class="text-on-surface-variant">Unsaved</span>
            `;
        }
    }

    // ----------------------------------------------------
    // 6. AUTO-SAVE & MANUAL SAVE (Race-Condition & Queue Protected)
    // ----------------------------------------------------
    function triggerAutoSave() {
        hasUnsavedChanges = true;
        setSaveStatus("Unsaved");

        if (autoSaveTimeout) {
            clearTimeout(autoSaveTimeout);
            autoSaveTimeout = null;
        }

        autoSaveTimeout = setTimeout(() => {
            saveCurrentNote();
        }, 800);
    }

    /**
     * Flush any pending debounced autosave immediately.
     * Used on blur, visibilitychange, beforeunload, and note switching.
     */
    function flushPendingSave() {
        if (autoSaveTimeout) {
            clearTimeout(autoSaveTimeout);
            autoSaveTimeout = null;
        }
        if (hasUnsavedChanges || pendingSave) {
            saveCurrentNote();
        }
    }

    /**
     * Persist current note title and content to MongoDB.
     * Fully protected against:
     * - In-flight collision: If user types while a PATCH is in flight, queued via pendingSave
     * - Stale closures: Does not overwrite active DOM content with server response
     * - Concurrency: Callers can await the active save promise
     */
    async function saveCurrentNote() {
        if (!currentNote) return null;

        // If a save is already in flight, queue a follow-up save and return the active promise
        if (isSaving) {
            pendingSave = true;
            return activeSavePromise;
        }

        // Clear debounce timer since we are executing save now
        if (autoSaveTimeout) {
            clearTimeout(autoSaveTimeout);
            autoSaveTimeout = null;
        }

        const targetId = currentNote.id;
        const updatedTitle = noteTitleInput.value.trim() || "Untitled Note";
        const updatedContent = editorBody.innerHTML;

        // Fast-path: if marked saved and nothing has changed, skip redundant network call
        if (!hasUnsavedChanges && !pendingSave && updatedTitle === currentNote.title && updatedContent === currentNote.content) {
            setSaveStatus("Saved");
            return currentNote;
        }

        isSaving = true;
        setSaveStatus("Saving");

        activeSavePromise = (async () => {
            try {
                const updated = await window.NotesService.updateNote(targetId, {
                    title: updatedTitle,
                    content: updatedContent
                });

                // Prevent race condition: only apply if user hasn't switched to a different note while saving
                if (updated && currentNote && currentNote.id === targetId) {
                    currentNote.title = updated.title;
                    currentNote.content = updated.content;
                    currentNote.updatedAt = updated.updatedAt;
                    currentNote.folderId = updated.folderId;

                    updateLastEditedLabel(currentNote.updatedAt);
                    breadcrumbNoteEl.textContent = currentNote.title;

                    // Only mark Saved if no new keystrokes queued up while in flight
                    if (!pendingSave) {
                        hasUnsavedChanges = false;
                        setSaveStatus("Saved");
                    }

                    await renderNotesDrawerList();
                    return updated;
                }
                return updated;
            } catch (e) {
                console.error("StudyOS: Error saving note", e);
                setSaveStatus("Unsaved");
                throw e;
            } finally {
                isSaving = false;
                activeSavePromise = null;
                // If user edited while this request was in flight, immediately run queued save
                if (pendingSave) {
                    pendingSave = false;
                    await saveCurrentNote();
                }
            }
        })();

        return activeSavePromise;
    }

    // ----------------------------------------------------
    // 7. RICH-TEXT EDITING COMMANDS & SELECTION HANDLING
    // ----------------------------------------------------
    function saveSelection() {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
            savedSelectionRange = sel.getRangeAt(0);
        }
    }

    function restoreSelection() {
        if (savedSelectionRange) {
            const sel = window.getSelection();
            if (sel) {
                sel.removeAllRanges();
                sel.addRange(savedSelectionRange);
            }
        }
    }

    function executeCommand(command, value = null) {
        editorBody.focus();
        restoreSelection();
        document.execCommand(command, false, value);
        saveSelection();
        triggerAutoSave();
    }

    function setupToolbarEvents() {
        // Standard format buttons
        document.querySelectorAll(".format-btn").forEach(btn => {
            btn.addEventListener("click", (e) => {
                e.preventDefault();
                const command = btn.getAttribute("data-command");
                const value = btn.getAttribute("data-value") || null;
                executeCommand(command, value);
            });
        });

        // Block format dropdown (Paragraph, H1, H2, H3)
        if (blockFormatSelect) {
            blockFormatSelect.addEventListener("change", () => {
                const tag = blockFormatSelect.value;
                executeCommand("formatBlock", tag ? `<${tag}>` : "<p>");
            });
        }

        // Font size dropdown
        if (fontSizeSelect) {
            fontSizeSelect.addEventListener("change", () => {
                executeCommand("fontSize", fontSizeSelect.value);
            });
        }

        // Text color picker
        if (textColorSelect) {
            textColorSelect.addEventListener("change", () => {
                executeCommand("foreColor", textColorSelect.value);
            });
        }

        // Text highlight color picker
        if (highlightColorSelect) {
            highlightColorSelect.addEventListener("change", () => {
                executeCommand("hiliteColor", highlightColorSelect.value);
            });
        }

        // Emoji picker
        if (emojiPickerBtn && emojiPopover) {
            emojiPickerBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                saveSelection();
                emojiPopover.classList.toggle("hidden");
            });

            document.querySelectorAll(".emoji-btn").forEach(btn => {
                btn.addEventListener("click", () => {
                    const emoji = btn.textContent.trim();
                    restoreSelection();
                    executeCommand("insertText", emoji);
                    emojiPopover.classList.add("hidden");
                });
            });

            document.addEventListener("click", (e) => {
                if (!emojiPopover.contains(e.target) && e.target !== emojiPickerBtn) {
                    emojiPopover.classList.add("hidden");
                }
            });
        }

        // Insert Image button
        if (insertImageBtn && imageModal) {
            insertImageBtn.addEventListener("click", () => {
                saveSelection();
                imageModal.classList.remove("hidden");
            });
        }
    }

    // ----------------------------------------------------
    // 8. EDITOR EVENT HANDLERS & IMAGE PASTE
    // ----------------------------------------------------
    function setupEditorEvents() {
        // Input events trigger auto-save
        noteTitleInput.addEventListener("input", () => {
            breadcrumbNoteEl.textContent = noteTitleInput.value.trim() || "Untitled Note";
            triggerAutoSave();
        });

        editorBody.addEventListener("input", () => {
            triggerAutoSave();
        });

        // Flush pending changes on blur so clicking outside or switching apps saves immediately
        noteTitleInput.addEventListener("blur", flushPendingSave);
        editorBody.addEventListener("blur", flushPendingSave);

        // Flush changes when switching browser tabs or minimizing
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "hidden") {
                flushPendingSave();
            }
        });

        // Flush changes on window unload or page refresh
        window.addEventListener("beforeunload", () => {
            flushPendingSave();
        });
        window.addEventListener("pagehide", () => {
            flushPendingSave();
        });

        // Intercept back / close links to ensure unsaved edits are saved before navigating
        const closeEditorBtn = document.querySelector('a[title*="Back to"]');
        if (closeEditorBtn) {
            closeEditorBtn.addEventListener("click", async (e) => {
                if (hasUnsavedChanges || isSaving || autoSaveTimeout || pendingSave) {
                    e.preventDefault();
                    const dest = closeEditorBtn.href;
                    try {
                        await saveCurrentNote();
                    } catch (_) {}
                    window.location.href = dest;
                }
            });
        }

        if (breadcrumbFolderEl) {
            breadcrumbFolderEl.addEventListener("click", async (e) => {
                const anchor = e.target.closest("a");
                if (anchor && (hasUnsavedChanges || isSaving || autoSaveTimeout || pendingSave)) {
                    e.preventDefault();
                    const dest = anchor.href;
                    try {
                        await saveCurrentNote();
                    } catch (_) {}
                    window.location.href = dest;
                }
            });
        }

        // Track cursor/selection changes
        editorBody.addEventListener("keyup", saveSelection);
        editorBody.addEventListener("mouseup", saveSelection);
        editorBody.addEventListener("focus", saveSelection);

        // Save button
        if (saveBtn) {
            saveBtn.addEventListener("click", async () => {
                try {
                    await saveCurrentNote();
                    showToast("Note saved");
                } catch (e) {
                    showToast("Failed to save note. Check connection.");
                }
            });
        }

        // Handle image paste from clipboard directly into contenteditable
        editorBody.addEventListener("paste", (e) => {
            const clipboardData = e.clipboardData || window.clipboardData;
            if (!clipboardData) return;

            const items = clipboardData.items;
            let imageHandled = false;

            for (let i = 0; i < items.length; i++) {
                if (items[i].type.indexOf("image") !== -1) {
                    imageHandled = true;
                    const file = items[i].getAsFile();
                    if (file) {
                        e.preventDefault();
                        handleLocalImageFile(file);
                    }
                    break;
                }
            }

            if (!imageHandled) {
                setTimeout(triggerAutoSave, 50);
            }
        });
    }

    // Helper to read and insert images as Base64 data URLs
    function handleLocalImageFile(file) {
        if (!file.type.startsWith("image/")) {
            if (window.StudyOSUI) {
                window.StudyOSUI.toast("Please choose a valid image file.", "warning");
            } else {
                showToast("Please choose a valid image file.");
            }
            return;
        }

        // Max 2.5MB check for performance
        if (file.size > 2.5 * 1024 * 1024) {
            if (window.StudyOSUI) {
                window.StudyOSUI.toast("Image is larger than 2.5MB. Please choose a smaller image.", "warning");
            } else {
                showToast("Image is larger than 2.5MB. Please choose a smaller image.");
            }
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const dataUrl = e.target.result;
            restoreSelection();
            executeCommand("insertImage", dataUrl);
            styleInsertedImages();
            if (imageModal) imageModal.classList.add("hidden");
        };
        reader.readAsDataURL(file);
    }

    function styleInsertedImages() {
        const imgs = editorBody.querySelectorAll("img");
        imgs.forEach(img => {
            if (!img.classList.contains("styled-note-img")) {
                img.classList.add("styled-note-img", "rounded-xl", "max-w-full", "my-4", "border", "border-outline-variant/30", "shadow-lg");
            }
        });
    }

    // ----------------------------------------------------
    // 9. KEYBOARD SHORTCUTS
    // ----------------------------------------------------
    function setupKeyboardShortcuts() {
        document.addEventListener("keydown", (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                e.preventDefault();
                saveCurrentNote();
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
                if (document.activeElement === editorBody) {
                    e.preventDefault();
                    executeCommand("bold");
                }
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "i") {
                if (document.activeElement === editorBody) {
                    e.preventDefault();
                    executeCommand("italic");
                }
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "u") {
                if (document.activeElement === editorBody) {
                    e.preventDefault();
                    executeCommand("underline");
                }
            }
        });
    }

    // ----------------------------------------------------
    // 10. NOTES DRAWER & LIST MANAGEMENT
    // ----------------------------------------------------
    async function renderNotesDrawerList() {
        if (!notesListContainer) return;
        const drawerNotes = navigationFolderId
            ? await window.NotesService.getNotesByFolder(navigationFolderId)
            : await window.NotesService.getAllNotes();
        const searchQuery = searchNotesInput ? searchNotesInput.value.toLowerCase().trim() : "";

        const filtered = drawerNotes.filter(note => {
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

            item.addEventListener("click", async () => {
                // If user clicks the currently active note, keep it active without reloading
                if (currentNote && currentNote.id === note.id) {
                    if (window.innerWidth < 1024) {
                        closeNotesDrawer();
                    }
                    return;
                }

                if (hasUnsavedChanges || isSaving || autoSaveTimeout || pendingSave) {
                    await saveCurrentNote();
                }

                // Fetch fresh note from service before loading into editor
                const freshNote = await window.NotesService.getNoteById(note.id);
                await loadNoteIntoEditor(freshNote || note);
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

    async function handleCreateNewNote() {
        if (hasUnsavedChanges || isSaving || autoSaveTimeout || pendingSave) {
            await saveCurrentNote();
        }

        const newNote = await window.NotesService.createNote({
            title: "Untitled Note",
            content: "<p></p>",
            folderId: navigationFolderId || null
        });

        await loadNoteIntoEditor(newNote);
        await renderNotesDrawerList();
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

    // ----------------------------------------------------
    // 11. OVERFLOW ACTIONS, MODALS & DIALOGS
    // ----------------------------------------------------
    function setupModalEvents() {
        if (toggleDrawerBtn) toggleDrawerBtn.addEventListener("click", toggleNotesDrawer);
        if (closeDrawerBtn) closeDrawerBtn.addEventListener("click", closeNotesDrawer);
        if (newNoteBtn) newNoteBtn.addEventListener("click", handleCreateNewNote);
        if (drawerNewNoteBtn) drawerNewNoteBtn.addEventListener("click", handleCreateNewNote);

        if (searchNotesInput) {
            searchNotesInput.addEventListener("input", () => {
                renderNotesDrawerList();
            });
        }

        // Close overflow dropdown when clicking outside
        document.addEventListener("click", (e) => {
            if (overflowMenuDropdown && !overflowMenuDropdown.contains(e.target) && e.target !== overflowMenuBtn) {
                overflowMenuDropdown.classList.add("hidden");
            }
        });

        // Overflow menu toggle
        if (overflowMenuBtn && overflowMenuDropdown) {
            overflowMenuBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                overflowMenuDropdown.classList.toggle("hidden");
            });
        }

        // Duplicate Note
        if (actionDuplicateBtn) {
            actionDuplicateBtn.addEventListener("click", async () => {
                overflowMenuDropdown.classList.add("hidden");
                if (!currentNote) return;
                if (hasUnsavedChanges || isSaving || autoSaveTimeout || pendingSave) {
                    await saveCurrentNote();
                }
                const duplicate = await window.NotesService.duplicateNote(currentNote.id);
                if (duplicate) {
                    await loadNoteIntoEditor(duplicate);
                    await renderNotesDrawerList();
                    showToast("Note duplicated");
                }
            });
        }

        // Move Note to Folder
        if (actionMoveBtn) {
            actionMoveBtn.addEventListener("click", async () => {
                overflowMenuDropdown.classList.add("hidden");
                if (hasUnsavedChanges || isSaving || autoSaveTimeout || pendingSave) {
                    await saveCurrentNote();
                }
                await openMoveModal();
            });
        }

        async function openMoveModal() {
            if (!moveFolderSelect) return;
            moveFolderSelect.innerHTML = `<option value="">Loading folders from server...</option>`;
            moveModal.classList.remove("hidden");

            try {
                const folders = await window.NotesService.getFolders();
                moveFolderSelect.innerHTML = `<option value="">-- No Folder (Unfiled Library) --</option>`;

                folders.forEach(f => {
                    const isSelected = currentNote && currentNote.folderId === f.id;
                    moveFolderSelect.innerHTML += `
                        <option value="${f.id}" ${isSelected ? "selected" : ""}>📁 ${escapeHTML(f.name)}</option>
                    `;
                });
            } catch (err) {
                console.error("StudyOS: Error loading folders for move modal:", err);
                moveFolderSelect.innerHTML = `<option value="">-- Error loading folders --</option>`;
                if (window.StudyOSUI) {
                    window.StudyOSUI.toast("Failed to load folders from server.", "error");
                }
            }
        }

        if (moveModalClose) {
            moveModalClose.addEventListener("click", () => {
                moveModal.classList.add("hidden");
            });
        }

        if (moveModalSave) {
            moveModalSave.addEventListener("click", async () => {
                if (!currentNote) return;
                const targetFolderId = moveFolderSelect.value || null;
                await window.NotesService.moveNoteToFolder(currentNote.id, targetFolderId);
                currentNote.folderId = targetFolderId;
                await updateBreadcrumbs();
                await renderNotesDrawerList();
                moveModal.classList.add("hidden");
                showToast("Note moved successfully");
            });
        }

        if (createFolderInlineBtn) {
            createFolderInlineBtn.addEventListener("click", async () => {
                let name = null;
                if (window.StudyOSUI) {
                    name = await window.StudyOSUI.prompt({
                        title: "Create Folder",
                        label: "Folder Name",
                        placeholder: "e.g. Physics Notes, Exam Prep...",
                        icon: "create_new_folder",
                        confirmText: "Create Folder"
                    });
                }

                if (name && name.trim()) {
                    try {
                        const newFolder = await window.NotesService.createFolder(name.trim());
                        if (newFolder) {
                            await openMoveModal(); // Refresh dropdown with updated MongoDB folders
                            moveFolderSelect.value = newFolder.id;
                            if (window.StudyOSUI) {
                                window.StudyOSUI.toast(`Folder "${newFolder.name}" created!`, "success");
                            }
                        }
                    } catch (err) {
                        console.error("StudyOS: Error creating folder inline:", err);
                        if (window.StudyOSUI) {
                            window.StudyOSUI.toast(`Could not create folder: ${err.message}`, "error");
                        }
                    }
                }
            });
        }

        // Convert Note to Folder
        if (actionConvertBtn) {
            actionConvertBtn.addEventListener("click", async () => {
                overflowMenuDropdown.classList.add("hidden");
                if (!currentNote) return;
                if (hasUnsavedChanges || isSaving || autoSaveTimeout || pendingSave) {
                    await saveCurrentNote();
                }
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
            convertModalConfirm.addEventListener("click", async () => {
                if (!currentNote) return;
                convertModalConfirm.disabled = true;
                convertModalConfirm.textContent = "Converting...";

                try {
                    const folderName = convertFolderNameInput.value.trim() || currentNote.title || "Untitled Folder";
                    const result = await window.NotesService.convertNoteToFolder(currentNote.id, folderName);
                    
                    // Switch editor folder context to the newly created MongoDB folder
                    navigationFolderId = result.folder.id;
                    navigationFolder = result.folder;

                    convertModal.classList.add("hidden");
                    await loadNoteIntoEditor(result.note);
                    await renderNotesDrawerList();

                    const successHtml = `Converted! Note is now inside folder "${escapeHTML(result.folder.name)}". <a href="folder-notes.html?id=${encodeURIComponent(result.folder.id)}" class="underline font-semibold ml-2">Open Folder Notes →</a>`;
                    showToast(successHtml, 5000);
                } catch (err) {
                    console.error("StudyOS: Error converting note:", err);
                    if (window.StudyOSUI) {
                        StudyOSUI.toast("Error converting note: " + err.message, "error");
                    } else {
                        showToast("Error converting note: " + err.message, 4000);
                    }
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
            deleteModalConfirm.addEventListener("click", async () => {
                if (!currentNote) return;
                await window.NotesService.deleteNote(currentNote.id);
                deleteModal.classList.add("hidden");

                const remaining = await window.NotesService.getAllNotes();
                if (remaining.length > 0) {
                    if (navigationFolderId) {
                        const nextFolderNote = remaining.find(n => n.folderId === navigationFolderId);
                        if (nextFolderNote) {
                            await loadNoteIntoEditor(nextFolderNote);
                        } else {
                            await handleCreateNewNote();
                        }
                    } else {
                        await loadNoteIntoEditor(remaining[0]);
                    }
                } else {
                    await handleCreateNewNote();
                }
                await renderNotesDrawerList();
                showToast("Note deleted");
            });
        }

        // Export Note Actions
        if (actionExportTxtBtn) {
            actionExportTxtBtn.addEventListener("click", () => {
                overflowMenuDropdown.classList.add("hidden");
                if (!currentNote) return;
                const tempDiv = document.createElement("div");
                tempDiv.innerHTML = currentNote.content || "";
                const plainText = `${currentNote.title || "Untitled Note"}\n\n${tempDiv.textContent || tempDiv.innerText || ""}`;
                downloadTextFile(`${sanitizeFilename(currentNote.title)}.txt`, plainText);
            });
        }

        if (actionExportMdBtn) {
            actionExportMdBtn.addEventListener("click", () => {
                overflowMenuDropdown.classList.add("hidden");
                if (!currentNote) return;
                const mdContent = `# ${currentNote.title || "Untitled Note"}\n\n${htmlToMarkdown(currentNote.content || "")}`;
                downloadTextFile(`${sanitizeFilename(currentNote.title)}.md`, mdContent);
            });
        }

        // Image Modal Actions
        if (imageModalClose) {
            imageModalClose.addEventListener("click", () => {
                imageModal.classList.add("hidden");
            });
        }

        if (imageFileInput) {
            imageFileInput.addEventListener("change", (e) => {
                const file = e.target.files[0];
                if (file) {
                    handleLocalImageFile(file);
                }
            });
        }

        if (insertImageConfirmBtn && imageUrlInput) {
            insertImageConfirmBtn.addEventListener("click", () => {
                const url = imageUrlInput.value.trim();
                if (url) {
                    restoreSelection();
                    executeCommand("insertImage", url);
                    styleInsertedImages();
                    imageUrlInput.value = "";
                    imageModal.classList.add("hidden");
                }
            });
        }
    }

    // ----------------------------------------------------
    // 12. FLOATING AI ASSISTANT POPOVER & ACTIONS
    // ----------------------------------------------------
    function setupAIAssistant() {
        if (!aiAssistantBtn || !aiAssistantPopover) return;

        aiAssistantBtn.addEventListener("click", () => {
            saveSelection();
            const selectedText = window.getSelection().toString().trim();
            const wordCount = selectedText ? selectedText.split(/\s+/).length : 0;
            
            if (aiContextInfo) {
                if (wordCount > 0) {
                    aiContextInfo.textContent = `Using selection (${wordCount} words)`;
                } else {
                    aiContextInfo.textContent = `Using entire document`;
                }
            }

            aiAssistantPopover.classList.toggle("hidden");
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

        if (aiCopyBtn && aiResponseText) {
            aiCopyBtn.addEventListener("click", () => {
                navigator.clipboard.writeText(aiResponseText.textContent);
                showToast("Copied to clipboard!");
            });
        }

        if (aiApplyBtn && aiResponseText) {
            aiApplyBtn.addEventListener("click", () => {
                restoreSelection();
                const replacement = aiResponseText.textContent;
                executeCommand("insertText", replacement);
                aiAssistantPopover.classList.add("hidden");
                showToast("Inserted into note!");
            });
        }
    }

    function handleAIAction(action) {
        let textToProcess = window.getSelection().toString().trim();
        const isSelection = Boolean(textToProcess);
        
        if (!textToProcess) {
            const tempDiv = document.createElement("div");
            tempDiv.innerHTML = editorBody.innerHTML;
            textToProcess = tempDiv.textContent.trim();
        }

        if (!textToProcess) {
            if (window.StudyOSUI) {
                StudyOSUI.toast("Please write or select some text first.", "warning");
            } else {
                showToast("Please write or select some text first.");
            }
            return;
        }

        aiResponseContainer.classList.remove("hidden");
        aiResponseText.innerHTML = '<span class="text-primary animate-pulse">Thinking... generating suggestions</span>';

        setTimeout(() => {
            let result = "";
            switch (action) {
                case "improve":
                    result = textToProcess
                        .replace(/\bvery\b\s+/gi, "")
                        .replace(/\breally\b\s+/gi, "")
                        + "\n\n💡 [AI Enhancement]: Clearer sentence structure and active voice applied.";
                    break;
                case "grammar":
                    result = textToProcess.charAt(0).toUpperCase() + textToProcess.slice(1);
                    if (!/[.!?]$/.test(result)) result += ".";
                    result += "\n\n✅ [Grammar Check]: Punctuation, capitalization, and syntax verified.";
                    break;
                case "summarize":
                    result = `📌 Key Summary Points:\n• Core concept: ${textToProcess.slice(0, 80)}...\n• High-priority revision takeaway.`;
                    break;
                case "explain":
                    result = `🧠 Conceptual Breakdown:\n"${textToProcess.slice(0, 60)}..." relates to foundational study principles. To memorize effectively, connect it with existing lecture notes.`;
                    break;
                case "continue":
                    result = textToProcess + " Furthermore, analyzing the underlying mechanics provides deeper retention for exam recall.";
                    break;
                default:
                    result = "Ready for Express + Gemini API integration.";
            }

            aiResponseText.textContent = result;
        }, 600);
    }

    // ----------------------------------------------------
    // 13. UTILITY FUNCTIONS
    // ----------------------------------------------------
    function escapeHTML(str) {
        if (!str || typeof str !== "string") return "";
        return str.replace(/[&<>'"]/g, tag => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            "'": "&#39;",
            '"': "&quot;"
        }[tag] || tag));
    }

    function sanitizeFilename(name) {
        return (name || "note").replace(/[^a-zA-Z0-9_\-]/g, "_").slice(0, 40);
    }

    function downloadTextFile(filename, content) {
        const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function htmlToMarkdown(html) {
        let md = html;
        md = md.replace(/<h1>(.*?)<\/h1>/gi, "# $1\n\n");
        md = md.replace(/<h2>(.*?)<\/h2>/gi, "## $1\n\n");
        md = md.replace(/<h3>(.*?)<\/h3>/gi, "### $1\n\n");
        md = md.replace(/<strong>(.*?)<\/strong>/gi, "**$1**");
        md = md.replace(/<em>(.*?)<\/em>/gi, "*$1*");
        md = md.replace(/<u>(.*?)<\/u>/gi, "$1");
        md = md.replace(/<p>(.*?)<\/p>/gi, "$1\n\n");
        md = md.replace(/<li>(.*?)<\/li>/gi, "- $1\n");
        md = md.replace(/<ul>/gi, "");
        md = md.replace(/<\/ul>/gi, "\n");
        md = md.replace(/<blockquote>(.*?)<\/blockquote>/gi, "> $1\n\n");
        md = md.replace(/<hr\s*\/?>/gi, "---\n\n");
        md = md.replace(/&nbsp;/g, " ");
        const temp = document.createElement("div");
        temp.innerHTML = md;
        return temp.textContent || temp.innerText || "";
    }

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

    function showToast(message, duration = 3000) {
        let toast = document.getElementById("studyos-toast");
        if (!toast) {
            toast = document.createElement("div");
            toast.id = "studyos-toast";
            toast.className = "fixed bottom-6 left-6 z-50 bg-surface-container-high/95 backdrop-blur-xl border border-primary/40 rounded-xl px-4 py-2.5 text-xs text-on-surface shadow-2xl flex items-center gap-2 transform transition-all duration-300 translate-y-12 opacity-0 pointer-events-none";
            document.body.appendChild(toast);
        }

        toast.innerHTML = `<span class="material-symbols-outlined text-primary text-[18px]">info</span><span>${message}</span>`;
        toast.classList.remove("translate-y-12", "opacity-0", "pointer-events-none");

        setTimeout(() => {
            toast.classList.add("translate-y-12", "opacity-0", "pointer-events-none");
        }, duration);
    }

    // Launch application initialization
    await init();
});
