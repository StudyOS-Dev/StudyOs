import { useEffect, useId, useRef, useState } from 'react';
import ModalDialog from './ModalDialog';

/**
 * Reusable single-field prompt dialog built on ModalDialog.
 * Supports autofocus, Enter submission, and synchronous validation.
 */
export default function PromptDialog({
  open,
  title = 'Enter Value',
  label,
  initialValue = '',
  placeholder = '',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  validate,
  onConfirm,
  onCancel,
}) {
  const inputRef = useRef(null);
  const inputId = useId();
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setValue(initialValue ?? '');
    setError('');
    const rafId = requestAnimationFrame(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [open, initialValue]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (typeof validate === 'function') {
      const validationError = validate(value);
      if (validationError) {
        setError(validationError);
        inputRef.current?.focus();
        return;
      }
    }
    onConfirm?.(value);
  };

  return (
    <ModalDialog open={open} onClose={onCancel} title={title} size="sm">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          {label && (
            <label
              htmlFor={inputId}
              className="block text-xs font-semibold text-[#c4c5d9] mb-2"
            >
              {label}
            </label>
          )}
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError('');
            }}
            placeholder={placeholder}
            className="w-full bg-[#131b2e] border border-[#434656]/50 rounded-xl px-3.5 py-2.5 text-sm text-[#dae2fd] placeholder:text-[#8e90a2]/60 focus:border-[#2e5bff] focus:ring-1 focus:ring-[#2e5bff] focus:outline-none"
          />
          {error && (
            <p role="alert" className="mt-2 text-xs text-[#ffb4ab]">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-[#c4c5d9] bg-[#222a3d] hover:bg-[#2d3449] transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#2e5bff] hover:bg-[#3d6bff] transition-colors shadow-[0_6px_16px_rgba(46,91,255,0.35)] cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
