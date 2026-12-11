import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

const SIZE_CLASSES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

/**
 * Reusable accessible native <dialog> primitive.
 * Handles Escape, optional backdrop dismiss, body scroll locking, and focus return.
 */
export default function ModalDialog({
  open,
  onClose,
  title,
  children,
  size = 'md',
  closeOnBackdrop = true,
  className = '',
}) {
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (document.activeElement instanceof HTMLElement) {
        previousFocusRef.current = document.activeElement;
      }
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected && typeof prev.focus === 'function') {
        prev.focus();
      }
    }
  }, [open]);

  // Lock body scroll while open and restore on close/unmount
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Restore focus cleanly if unmounted while open
  useEffect(() => {
    return () => {
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected && typeof prev.focus === 'function') {
        prev.focus();
      }
    };
  }, []);

  const handleCancel = (e) => {
    e.preventDefault();
    onClose?.();
  };

  const handleBackdropClick = (e) => {
    if (closeOnBackdrop && e.target === dialogRef.current) {
      onClose?.();
    }
  };

  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={title ? titleId : undefined}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      className={`w-[calc(100%-2rem)] ${sizeClass} rounded-2xl bg-[#171f33] text-[#dae2fd] border border-[#434656]/50 p-0 shadow-2xl overflow-hidden ${className}`}
    >
      {open && (
        <div className="flex flex-col max-h-[calc(100dvh-2rem)]">
          {title && (
            <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[#434656]/35 shrink-0">
              <h2 id={titleId} className="font-display text-base font-bold text-[#dae2fd]">
                {title}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#c4c5d9] hover:text-[#dae2fd] hover:bg-[#2d3449]/60 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
          <div className="p-6 overflow-y-auto">{children}</div>
        </div>
      )}
    </dialog>
  );
}
