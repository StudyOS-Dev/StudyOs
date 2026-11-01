/**
 * StudyOS - Unified UI Interaction System
 *
 * Provides modern, accessible, beautifully designed custom dialogs,
 * confirmations, text prompts, and toast notifications matching the
 * StudyOS dark glassmorphism design system.
 *
 * Accessibility & Robustness features:
 * - WAI-ARIA Dialog semantics (role="dialog", aria-modal="true", aria-labelledby, aria-describedby)
 * - Strict Tab / Shift+Tab keyboard focus trapping
 * - Automatic background isolation via inert and overflow locking
 * - Pre-opening focus capture and post-dismissal focus restoration
 * - Predictable FIFO modal queue for concurrent dialog invocations
 * - Accessible Live Region toasts (role="status" / role="alert", aria-live="polite" / "assertive")
 * - Hover and keyboard-focus pause/resume timer for toasts
 *
 * Exposes window.StudyOSUI:
 *   - StudyOSUI.prompt(options): Promise<string|null>
 *   - StudyOSUI.confirm(options): Promise<boolean>
 *   - StudyOSUI.alert(options): Promise<void>
 *   - StudyOSUI.toast(message, type, duration): void
 */

(function (window) {
    'use strict';

    function escapeHTML(str) {
        if (!str || typeof str !== 'string') return '';
        return str.replace(/[&<>'"]/g, tag => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
        }[tag] || tag));
    }

    let idCounter = 0;
    function uniqueId(prefix = 'studyos-ui') {
        idCounter += 1;
        return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
    }

    // ----------------------------------------------------
    // 1. TOAST NOTIFICATION CONTAINER & SYSTEM
    // ----------------------------------------------------
    let toastContainer = null;

    function getToastContainer() {
        if (toastContainer && document.body && document.body.contains(toastContainer)) {
            return toastContainer;
        }
        let existing = document.getElementById('toast-container');
        if (existing) {
            toastContainer = existing;
            if (!toastContainer.getAttribute('aria-live')) {
                toastContainer.setAttribute('aria-live', 'polite');
            }
            return toastContainer;
        }

        toastContainer = document.createElement('div');
        toastContainer.id = 'toast-container';
        toastContainer.className = 'fixed bottom-6 left-6 z-[9999] flex flex-col gap-2 pointer-events-none max-w-sm w-full';
        toastContainer.setAttribute('aria-live', 'polite');
        toastContainer.setAttribute('aria-atomic', 'false');
        if (document.body) {
            document.body.appendChild(toastContainer);
        }
        return toastContainer;
    }

    /**
     * Display a floating, accessible glassmorphism toast notification
     *
     * @param {string} message - Notification text
     * @param {'info'|'success'|'error'|'warning'} [type='info'] - Severity variant
     * @param {number} [duration=3500] - Display duration in ms
     */
    function toast(message, type = 'info', duration = 3500) {
        if (!message) return;
        const container = getToastContainer();
        if (!container) return;

        const toastEl = document.createElement('div');
        toastEl.className = 'px-4 py-3 rounded-2xl text-xs flex items-center gap-3 shadow-2xl backdrop-blur-xl border transition-all duration-300 pointer-events-auto transform translate-y-4 opacity-0 outline-none focus:ring-1 focus:ring-primary/60';
        toastEl.setAttribute('tabindex', '0');

        // Accessible live-region semantics
        if (type === 'error') {
            toastEl.setAttribute('role', 'alert');
            toastEl.setAttribute('aria-live', 'assertive');
            toastEl.setAttribute('aria-atomic', 'true');
        } else {
            toastEl.setAttribute('role', 'status');
            toastEl.setAttribute('aria-live', 'polite');
            toastEl.setAttribute('aria-atomic', 'true');
        }

        let iconName = 'info';
        let colorClasses = 'bg-surface-container-high/95 border-outline-variant/40 text-on-surface';
        let iconColor = 'text-primary';

        if (type === 'success') {
            iconName = 'check_circle';
            colorClasses = 'bg-surface-container-high/95 border-primary/40 text-on-surface shadow-[0_10px_30px_rgba(46,91,255,0.15)]';
            iconColor = 'text-primary';
        } else if (type === 'error') {
            iconName = 'error';
            colorClasses = 'bg-error-container/90 border-error/50 text-on-error-container shadow-[0_10px_30px_rgba(255,180,171,0.15)]';
            iconColor = 'text-error';
        } else if (type === 'warning') {
            iconName = 'warning';
            colorClasses = 'bg-surface-container-high/95 border-amber-500/50 text-amber-200 shadow-[0_10px_30px_rgba(245,158,11,0.15)]';
            iconColor = 'text-amber-400';
        }

        toastEl.className += ` ${colorClasses}`;
        toastEl.innerHTML = `
            <div class="w-6 h-6 rounded-lg bg-surface-variant/50 flex items-center justify-center shrink-0" aria-hidden="true">
                <span class="material-symbols-outlined text-[18px] ${iconColor}" aria-hidden="true">${iconName}</span>
            </div>
            <span class="flex-1 font-body-md leading-relaxed break-words">${escapeHTML(message)}</span>
            <button type="button" class="toast-close p-1 hover:opacity-75 text-on-surface-variant transition-opacity rounded-lg" title="Dismiss" aria-label="Dismiss notification">
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
            </button>
        `;

        const closeBtn = toastEl.querySelector('.toast-close');
        let remainingMs = Math.max(1000, duration);
        let timerStart = Date.now();
        let removeTimeout = null;
        let isHovered = false;
        let isFocused = false;
        let isDismissed = false;

        function dismiss() {
            if (isDismissed) return;
            isDismissed = true;

            if (removeTimeout) {
                clearTimeout(removeTimeout);
                removeTimeout = null;
            }

            toastEl.removeEventListener('mouseenter', onMouseEnter);
            toastEl.removeEventListener('mouseleave', onMouseLeave);
            toastEl.removeEventListener('focusin', onFocusIn);
            toastEl.removeEventListener('focusout', onFocusOut);

            toastEl.classList.add('translate-y-4', 'opacity-0');
            setTimeout(() => {
                if (toastEl.parentElement) {
                    toastEl.parentElement.removeChild(toastEl);
                }
            }, 300);
        }

        function startTimer() {
            if (remainingMs <= 0) {
                dismiss();
                return;
            }
            timerStart = Date.now();
            removeTimeout = setTimeout(dismiss, remainingMs);
        }

        function pauseTimer() {
            if (isDismissed || !removeTimeout) return;
            clearTimeout(removeTimeout);
            removeTimeout = null;
            const elapsed = Date.now() - timerStart;
            remainingMs = Math.max(0, remainingMs - elapsed);
        }

        function resumeTimer() {
            if (isDismissed || removeTimeout) return;
            if (!isHovered && !isFocused) {
                startTimer();
            }
        }

        function onMouseEnter() {
            isHovered = true;
            pauseTimer();
        }

        function onMouseLeave() {
            isHovered = false;
            resumeTimer();
        }

        function onFocusIn() {
            isFocused = true;
            pauseTimer();
        }

        function onFocusOut(e) {
            // Check if focus simply moved to another element inside this toast
            setTimeout(() => {
                if (!toastEl.contains(document.activeElement)) {
                    isFocused = false;
                    resumeTimer();
                }
            }, 10);
        }

        toastEl.addEventListener('mouseenter', onMouseEnter);
        toastEl.addEventListener('mouseleave', onMouseLeave);
        toastEl.addEventListener('focusin', onFocusIn);
        toastEl.addEventListener('focusout', onFocusOut);

        if (closeBtn) closeBtn.addEventListener('click', dismiss);

        container.appendChild(toastEl);

        // Animate entrance
        requestAnimationFrame(() => {
            toastEl.classList.remove('translate-y-4', 'opacity-0');
        });

        startTimer();
    }

    // ----------------------------------------------------
    // 2. MODAL & DIALOG FRAMEWORK (ACCESSIBILITY & QUEUE)
    // ----------------------------------------------------
    let activeModalBackdrop = null;
    let activeKeydownHandler = null;
    let previouslyFocusedElement = null;
    let inertElements = [];

    // Predictable FIFO Modal Queue for concurrent modal requests
    const modalQueue = [];
    let isModalProcessing = false;

    function setBackgroundInert(activeBackdrop) {
        inertElements = [];
        if (!document.body) return;

        const children = Array.from(document.body.children);
        for (const child of children) {
            if (child !== activeBackdrop && child.id !== 'toast-container' && !child.contains(activeBackdrop)) {
                if (!child.hasAttribute('inert')) {
                    child.setAttribute('inert', '');
                    try { child.inert = true; } catch (_) {}
                    inertElements.push(child);
                }
            }
        }
    }

    function restoreBackgroundInert() {
        for (const el of inertElements) {
            if (document.body && document.body.contains(el)) {
                el.removeAttribute('inert');
                try { el.inert = false; } catch (_) {}
            }
        }
        inertElements = [];
    }

    function cleanupActiveModal() {
        if (activeKeydownHandler) {
            document.removeEventListener('keydown', activeKeydownHandler, true);
            activeKeydownHandler = null;
        }

        if (activeModalBackdrop && activeModalBackdrop.parentElement) {
            activeModalBackdrop.parentElement.removeChild(activeModalBackdrop);
            activeModalBackdrop = null;
        }

        if (document.body) {
            document.body.classList.remove('overflow-hidden');
        }

        restoreBackgroundInert();

        // Restore focus to the element that was focused prior to modal opening
        if (previouslyFocusedElement && typeof previouslyFocusedElement.focus === 'function') {
            try {
                if (document.body && document.body.contains(previouslyFocusedElement)) {
                    previouslyFocusedElement.focus();
                }
            } catch (_) {}
        }
        previouslyFocusedElement = null;
    }

    /**
     * Trap Tab and Shift+Tab keyboard focus within the active dialog
     */
    function trapFocus(dialog, event) {
        if (event.key !== 'Tab') return;

        const focusableSelector = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
        const focusables = Array.from(dialog.querySelectorAll(focusableSelector)).filter(el => {
            if (typeof el.offsetWidth === 'number' && (el.offsetWidth > 0 || el.offsetHeight > 0)) {
                return true;
            }
            return !el.classList.contains('hidden') && el.style.display !== 'none';
        });

        if (focusables.length === 0) {
            event.preventDefault();
            return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (event.shiftKey) {
            if (document.activeElement === first || !dialog.contains(document.activeElement)) {
                event.preventDefault();
                last.focus();
            }
        } else {
            if (document.activeElement === last || !dialog.contains(document.activeElement)) {
                event.preventDefault();
                first.focus();
            }
        }
    }

    /**
     * Enqueue a modal executor ensuring predictable FIFO processing without dropped promises
     */
    function enqueueModal(modalExecutor) {
        return new Promise((resolve, reject) => {
            modalQueue.push({ executor: modalExecutor, resolve, reject });
            processModalQueue();
        });
    }

    function processModalQueue() {
        if (isModalProcessing || modalQueue.length === 0) return;
        isModalProcessing = true;

        const { executor, resolve, reject } = modalQueue.shift();
        let finished = false;

        function safeResolve(result) {
            if (finished) return;
            finished = true;
            cleanupActiveModal();
            resolve(result);
            setTimeout(() => {
                isModalProcessing = false;
                processModalQueue();
            }, 40);
        }

        function safeReject(err) {
            if (finished) return;
            finished = true;
            cleanupActiveModal();
            reject(err);
            setTimeout(() => {
                isModalProcessing = false;
                processModalQueue();
            }, 40);
        }

        try {
            executor(safeResolve, safeReject);
        } catch (err) {
            safeReject(err);
        }
    }

    /**
     * Create base modal dialog overlay with animations, ARIA semantics, and backdrop
     */
    function createModalOverlay({
        title,
        hasDescription = false,
        icon = 'info',
        iconColor = 'text-primary',
        iconBg = 'bg-primary-container/20 border-primary-container/30'
    }) {
        // Record currently active element to restore focus on close
        previouslyFocusedElement = document.activeElement;

        const titleId = uniqueId('dialog-title');
        const descId = hasDescription ? uniqueId('dialog-desc') : null;

        const backdrop = document.createElement('div');
        backdrop.className = 'fixed inset-0 z-[1000] bg-black/70 backdrop-blur-md flex items-center justify-center p-4 transition-opacity duration-200 opacity-0';

        const dialog = document.createElement('div');
        dialog.className = 'bg-surface-container-high/95 backdrop-blur-xl border border-outline-variant/40 rounded-2xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.6)] w-full max-w-md transform transition-all duration-200 scale-95 opacity-0 flex flex-col gap-4 text-on-surface';
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('aria-labelledby', titleId);
        if (descId) {
            dialog.setAttribute('aria-describedby', descId);
        }

        dialog.innerHTML = `
            <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl ${iconBg} border flex items-center justify-center shrink-0" aria-hidden="true">
                    <span class="material-symbols-outlined text-[22px] ${iconColor}" aria-hidden="true">${icon}</span>
                </div>
                <h3 id="${titleId}" class="font-headline-md text-base font-bold text-on-surface truncate flex-1">${escapeHTML(title)}</h3>
                <button type="button" class="modal-close-icon p-1 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/50 transition-colors" aria-label="Close dialog">
                    <span class="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
                </button>
            </div>
            <div class="modal-content-area flex flex-col gap-3"></div>
            <div class="modal-actions-area flex items-center justify-end gap-2.5 pt-2 border-t border-outline-variant/20"></div>
        `;

        backdrop.appendChild(dialog);
        document.body.appendChild(backdrop);
        document.body.classList.add('overflow-hidden');
        activeModalBackdrop = backdrop;

        // Isolate background elements from keyboard and screen readers
        setBackgroundInert(backdrop);

        // Animate entrance
        requestAnimationFrame(() => {
            backdrop.classList.remove('opacity-0');
            dialog.classList.remove('scale-95', 'opacity-0');
            dialog.classList.add('scale-100', 'opacity-100');
        });

        return { backdrop, dialog, titleId, descId };
    }

    /**
     * Interactive text-input prompt dialog
     * Replaces window.prompt()
     *
     * @param {Object} options
     * @param {string} options.title - Dialog title
     * @param {string} [options.message] - Descriptive message / helper prompt
     * @param {string} [options.label] - Input field label
     * @param {string} [options.placeholder] - Placeholder text
     * @param {string} [options.defaultValue=''] - Initial input value
     * @param {string} [options.confirmText='Confirm'] - Confirm button text
     * @param {string} [options.cancelText='Cancel'] - Cancel button text
     * @param {string} [options.icon='edit'] - Material Symbols icon
     * @param {Function} [options.validate] - Optional validation function (value) => string|null
     * @returns {Promise<string|null>} Resolves to entered text if confirmed, or null if cancelled
     */
    function prompt(options = {}) {
        return enqueueModal((safeResolve) => {
            const {
                title = 'Input Required',
                message = '',
                label = '',
                placeholder = '',
                defaultValue = '',
                confirmText = 'Save',
                cancelText = 'Cancel',
                icon = 'edit_note',
                validate = null
            } = options;

            const inputId = uniqueId('prompt-input');
            const errorId = uniqueId('prompt-error');
            const labelId = label ? uniqueId('prompt-label') : null;

            const { backdrop, dialog, descId } = createModalOverlay({
                title,
                hasDescription: Boolean(message),
                icon,
                iconColor: 'text-primary',
                iconBg: 'bg-primary-container/20 border-primary-container/30'
            });

            const contentArea = dialog.querySelector('.modal-content-area');
            const actionsArea = dialog.querySelector('.modal-actions-area');
            const closeIcon = dialog.querySelector('.modal-close-icon');

            contentArea.innerHTML = `
                ${message ? `<p id="${descId}" class="text-xs text-on-surface-variant leading-relaxed">${escapeHTML(message)}</p>` : ''}
                <div class="flex flex-col gap-1.5">
                    ${label ? `<label id="${labelId}" for="${inputId}" class="text-[11px] font-label-md text-on-surface-variant font-medium">${escapeHTML(label)}</label>` : ''}
                    <input id="${inputId}" type="text" class="modal-input w-full bg-surface-container-lowest/80 border border-outline-variant/40 focus:border-primary focus:ring-1 focus:ring-primary rounded-xl px-3.5 py-2.5 text-xs text-on-surface placeholder:text-on-surface-variant/50 outline-none transition-all" placeholder="${escapeHTML(placeholder)}" value="${escapeHTML(defaultValue)}" ${labelId ? `aria-labelledby="${labelId}"` : ''} aria-describedby="${errorId}${descId ? ` ${descId}` : ''}">
                    <span id="${errorId}" class="modal-input-error text-[11px] text-error hidden leading-tight pt-0.5" role="alert" aria-live="assertive"></span>
                </div>
            `;

            actionsArea.innerHTML = `
                <button type="button" class="btn-cancel px-4 py-2 rounded-xl text-xs font-label-md text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/50 transition-colors">
                    ${escapeHTML(cancelText)}
                </button>
                <button type="button" class="btn-confirm px-5 py-2.5 rounded-xl text-xs font-label-md font-semibold bg-primary-container hover:bg-primary text-on-primary-container hover:text-on-primary transition-all shadow-md active:scale-95">
                    ${escapeHTML(confirmText)}
                </button>
            `;

            const inputEl = dialog.querySelector('.modal-input');
            const errorEl = dialog.querySelector('.modal-input-error');
            const confirmBtn = dialog.querySelector('.btn-confirm');
            const cancelBtn = dialog.querySelector('.btn-cancel');

            function handleConfirm() {
                const val = inputEl.value.trim();
                if (validate) {
                    const err = validate(val);
                    if (err) {
                        errorEl.textContent = err;
                        errorEl.classList.remove('hidden');
                        inputEl.classList.add('border-error');
                        inputEl.setAttribute('aria-invalid', 'true');
                        inputEl.focus();
                        return;
                    }
                } else if (!val) {
                    errorEl.textContent = 'This field cannot be empty.';
                    errorEl.classList.remove('hidden');
                    inputEl.classList.add('border-error');
                    inputEl.setAttribute('aria-invalid', 'true');
                    inputEl.focus();
                    return;
                }
                safeResolve(val);
            }

            confirmBtn.addEventListener('click', handleConfirm);
            cancelBtn.addEventListener('click', () => safeResolve(null));
            closeIcon.addEventListener('click', () => safeResolve(null));

            // Dismiss on backdrop click
            backdrop.addEventListener('click', (e) => {
                if (e.target === backdrop) safeResolve(null);
            });

            // Keyboard navigation: Tab trap, Enter submit, Escape cancel
            activeKeydownHandler = (e) => {
                trapFocus(dialog, e);
                if (e.key === 'Escape') {
                    e.preventDefault();
                    safeResolve(null);
                } else if (e.key === 'Enter' && document.activeElement === inputEl) {
                    e.preventDefault();
                    handleConfirm();
                }
            };
            document.addEventListener('keydown', activeKeydownHandler, true);

            // Real-time error clearance on typing
            inputEl.addEventListener('input', () => {
                errorEl.classList.add('hidden');
                inputEl.classList.remove('border-error');
                inputEl.removeAttribute('aria-invalid');
            });

            // Auto-focus and select
            setTimeout(() => {
                inputEl.focus();
                if (defaultValue) inputEl.select();
            }, 50);
        });
    }

    /**
     * Confirmation dialog for important or destructive actions
     * Replaces window.confirm()
     *
     * @param {Object} options
     * @param {string} options.title - Dialog title
     * @param {string} options.message - Question or descriptive warning
     * @param {string} [options.confirmText='Confirm'] - Confirm button text
     * @param {string} [options.cancelText='Cancel'] - Cancel button text
     * @param {boolean} [options.isDestructive=false] - When true, colors button in error/red tone
     * @param {string} [options.icon='help'] - Material Symbols icon
     * @returns {Promise<boolean>} Resolves to true if confirmed, false if cancelled
     */
    function confirm(options = {}) {
        return enqueueModal((safeResolve) => {
            const {
                title = 'Confirm Action',
                message = 'Are you sure you want to proceed?',
                confirmText = 'Confirm',
                cancelText = 'Cancel',
                isDestructive = false,
                icon = isDestructive ? 'warning' : 'help'
            } = options;

            const iconColor = isDestructive ? 'text-error' : 'text-primary';
            const iconBg = isDestructive ? 'bg-error-container/20 border-error/30' : 'bg-primary-container/20 border-primary-container/30';

            const { backdrop, dialog, descId } = createModalOverlay({
                title,
                hasDescription: Boolean(message),
                icon,
                iconColor,
                iconBg
            });

            const contentArea = dialog.querySelector('.modal-content-area');
            const actionsArea = dialog.querySelector('.modal-actions-area');
            const closeIcon = dialog.querySelector('.modal-close-icon');

            contentArea.innerHTML = `
                <p id="${descId}" class="text-xs text-on-surface-variant leading-relaxed break-words">${escapeHTML(message)}</p>
            `;

            const confirmBtnClasses = isDestructive
                ? 'bg-error hover:bg-error-container text-on-error hover:text-on-error-container font-semibold shadow-md active:scale-95'
                : 'bg-primary-container hover:bg-primary text-on-primary-container hover:text-on-primary font-semibold shadow-md active:scale-95';

            actionsArea.innerHTML = `
                <button type="button" class="btn-cancel px-4 py-2 rounded-xl text-xs font-label-md text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/50 transition-colors">
                    ${escapeHTML(cancelText)}
                </button>
                <button type="button" class="btn-confirm px-5 py-2.5 rounded-xl text-xs font-label-md transition-all ${confirmBtnClasses}">
                    ${escapeHTML(confirmText)}
                </button>
            `;

            const confirmBtn = dialog.querySelector('.btn-confirm');
            const cancelBtn = dialog.querySelector('.btn-cancel');

            confirmBtn.addEventListener('click', () => safeResolve(true));
            cancelBtn.addEventListener('click', () => safeResolve(false));
            closeIcon.addEventListener('click', () => safeResolve(false));

            backdrop.addEventListener('click', (e) => {
                if (e.target === backdrop) safeResolve(false);
            });

            activeKeydownHandler = (e) => {
                trapFocus(dialog, e);
                if (e.key === 'Escape') {
                    e.preventDefault();
                    safeResolve(false);
                }
            };
            document.addEventListener('keydown', activeKeydownHandler, true);

            setTimeout(() => {
                confirmBtn.focus();
            }, 50);
        });
    }

    /**
     * Informative modal dialog (for critical notices or required acknowledgements)
     * Replaces blocking window.alert()
     *
     * @param {Object} options
     * @param {string} options.title - Dialog title
     * @param {string} options.message - Descriptive text
     * @param {string} [options.confirmText='Understood'] - Button text
     * @param {'info'|'error'|'warning'|'success'} [options.type='info'] - Severity type
     * @returns {Promise<void>}
     */
    function alert(options = {}) {
        return enqueueModal((safeResolve) => {
            const {
                title = 'Notice',
                message = '',
                confirmText = 'OK',
                type = 'info'
            } = options;

            let icon = 'info';
            let iconColor = 'text-primary';
            let iconBg = 'bg-primary-container/20 border-primary-container/30';

            if (type === 'error') {
                icon = 'error';
                iconColor = 'text-error';
                iconBg = 'bg-error-container/20 border-error/30';
            } else if (type === 'warning') {
                icon = 'warning';
                iconColor = 'text-amber-400';
                iconBg = 'bg-amber-500/20 border-amber-500/30';
            } else if (type === 'success') {
                icon = 'check_circle';
                iconColor = 'text-primary';
                iconBg = 'bg-primary-container/20 border-primary-container/30';
            }

            const { backdrop, dialog, descId } = createModalOverlay({
                title,
                hasDescription: Boolean(message),
                icon,
                iconColor,
                iconBg
            });

            const contentArea = dialog.querySelector('.modal-content-area');
            const actionsArea = dialog.querySelector('.modal-actions-area');
            const closeIcon = dialog.querySelector('.modal-close-icon');

            contentArea.innerHTML = `
                <p id="${descId}" class="text-xs text-on-surface-variant leading-relaxed break-words">${escapeHTML(message)}</p>
            `;

            actionsArea.innerHTML = `
                <button type="button" class="btn-confirm px-5 py-2.5 rounded-xl text-xs font-label-md font-semibold bg-primary-container hover:bg-primary text-on-primary-container hover:text-on-primary transition-all shadow-md active:scale-95">
                    ${escapeHTML(confirmText)}
                </button>
            `;

            const confirmBtn = dialog.querySelector('.btn-confirm');

            confirmBtn.addEventListener('click', () => safeResolve());
            closeIcon.addEventListener('click', () => safeResolve());

            backdrop.addEventListener('click', (e) => {
                if (e.target === backdrop) safeResolve();
            });

            activeKeydownHandler = (e) => {
                trapFocus(dialog, e);
                if (e.key === 'Escape' || e.key === 'Enter') {
                    e.preventDefault();
                    safeResolve();
                }
            };
            document.addEventListener('keydown', activeKeydownHandler, true);

            setTimeout(() => {
                confirmBtn.focus();
            }, 50);
        });
    }

    // Expose public API on window
    window.StudyOSUI = {
        toast,
        prompt,
        confirm,
        alert
    };

})(typeof window !== 'undefined' ? window : this);
