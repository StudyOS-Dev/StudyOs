import { useEffect, useId, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  destructive = true,
  busy = false,
  onConfirm,
  onClose,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    onClose?.();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      onClick={(e) => {
        const dialog = dialogRef.current;
        if (!dialog || busy) return;
        const rect = dialog.getBoundingClientRect();
        const outside =
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom;
        if (outside) handleClose();
      }}
      className="w-full max-w-md rounded-3xl bg-[#171f33] border border-[#434656]/50 text-[#dae2fd] p-6 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              destructive
                ? 'bg-[#93000a]/30 text-[#ffb4ab] border border-[#ffb4ab]/30'
                : 'bg-[#2e5bff]/20 text-[#b8c3ff] border border-[#2e5bff]/40'
            }`}
          >
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 id={titleId} className="font-display text-lg font-bold text-[#dae2fd]">
            {title}
          </h1>
        </div>
        <button
          type="button"
          onClick={handleClose}
          disabled={busy}
          aria-label="Close dialog"
          className="p-1.5 rounded-xl text-[#8e90a2] hover:text-[#dae2fd] hover:bg-[#2d3449]/60 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <p className="text-sm text-[#c4c5d9] leading-relaxed mb-6 pl-13 whitespace-pre-line">{message}</p>

      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          autoFocus
          disabled={busy}
          onClick={handleClose}
          className="px-4 py-2.5 rounded-xl text-sm font-semibold text-[#c4c5d9] hover:text-[#dae2fd] hover:bg-[#2d3449]/60 transition-colors cursor-pointer"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className={`px-5 py-2.5 rounded-xl text-sm font-semibold shadow-lg transition-all cursor-pointer disabled:opacity-50 ${
            destructive
              ? 'bg-[#e11d48] hover:bg-[#be123c] text-white'
              : 'bg-[#2e5bff] hover:bg-[#1e48e6] text-white'
          }`}
        >
          {busy ? 'Working...' : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
