import { useEffect, useId, useRef, useState } from 'react';
import { FolderInput, FolderPlus, ImagePlus, Plus, X } from 'lucide-react';

export function MoveNoteModal({
  open,
  folders = [],
  currentFolderId,
  onClose,
  onSave,
  onCreateFolder,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const selectId = useId();
  const newFolderInputId = useId();

  const [selectedFolderId, setSelectedFolderId] = useState(currentFolderId || '');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedFolderId(currentFolderId || '');
      setCreatingFolder(false);
      setNewFolderName('');
    }
  }, [open, currentFolderId]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleClose = () => {
    if (busy) return;
    if (dialogRef.current) dialogRef.current.returnValue = '';
    onClose?.();
  };

  const handleInlineCreate = async () => {
    if (!newFolderName.trim() || busy) return;
    setBusy(true);
    try {
      const created = await onCreateFolder(newFolderName.trim());
      if (created && created.id) {
        setSelectedFolderId(created.id);
        setCreatingFolder(false);
        setNewFolderName('');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      className="w-full max-w-md rounded-3xl bg-[#222a3d] border border-[#434656]/50 text-[#dae2fd] p-6 shadow-2xl"
    >
      <div className="flex items-center justify-between mb-2">
        <h1 id={titleId} className="font-display text-lg font-bold flex items-center gap-2">
          <FolderInput className="w-5 h-5 text-[#b8c3ff]" aria-hidden="true" />
          <span>Move Note to Folder</span>
        </h1>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close dialog"
          className="p-1.5 rounded-xl text-[#8e90a2] hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <p className="text-xs text-[#c4c5d9] mb-4">
        Choose a destination folder for this note or keep it unfiled in your Library.
      </p>

      <div className="space-y-4 mb-6">
        <div>
          <label htmlFor={selectId} className="block text-xs font-semibold text-[#c4c5d9] mb-1.5">
            Select Folder
          </label>
          <select
            id={selectId}
            value={selectedFolderId}
            onChange={(e) => setSelectedFolderId(e.target.value)}
            className="w-full bg-[#131b2e] border border-[#434656]/40 rounded-xl px-3 py-2.5 text-sm text-[#dae2fd] focus:border-[#2e5bff] focus:outline-none"
          >
            <option value="">-- No Folder (Unfiled Library) --</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>

        {!creatingFolder ? (
          <div className="text-center">
            <button
              type="button"
              onClick={() => setCreatingFolder(true)}
              className="text-xs text-[#b8c3ff] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Create a new folder</span>
            </button>
          </div>
        ) : (
          <div className="p-3 rounded-xl bg-[#131b2e] border border-[#434656]/35 space-y-2">
            <label htmlFor={newFolderInputId} className="block text-xs font-semibold text-[#c4c5d9]">
              New Folder Name
            </label>
            <div className="flex gap-2">
              <input
                id={newFolderInputId}
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="e.g. Physics Notes..."
                className="flex-1 bg-[#171f33] border border-[#434656]/40 rounded-lg px-3 py-1.5 text-xs text-[#dae2fd] focus:border-[#2e5bff] focus:outline-none"
              />
              <button
                type="button"
                disabled={busy || !newFolderName.trim()}
                onClick={handleInlineCreate}
                className="px-3 py-1.5 rounded-lg bg-[#2e5bff] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Add
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#434656]/25">
        <button
          type="button"
          onClick={handleClose}
          className="px-4 py-2 rounded-xl text-xs font-semibold text-[#c4c5d9] hover:text-white hover:bg-[#2d3449]/50 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onSave(selectedFolderId || null);
            } finally {
              setBusy(false);
            }
          }}
          className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#2e5bff] text-white hover:bg-[#1e48e6] shadow-md cursor-pointer disabled:opacity-50"
        >
          Move Note
        </button>
      </div>
    </dialog>
  );
}

export function ConvertToFolderModal({ open, defaultName, onClose, onConfirm }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const inputId = useId();
  const [folderName, setFolderName] = useState(defaultName || '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setFolderName(defaultName || 'New Folder');
  }, [open, defaultName]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleClose = () => {
    if (busy) return;
    if (dialogRef.current) dialogRef.current.returnValue = '';
    onClose?.();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      className="w-full max-w-md rounded-3xl bg-[#222a3d] border border-[#2e5bff]/40 text-[#dae2fd] p-6 shadow-2xl"
    >
      <div className="w-12 h-12 rounded-xl bg-[#2e5bff]/20 border border-[#2e5bff]/40 flex items-center justify-center text-[#b8c3ff] mb-3">
        <FolderPlus className="w-6 h-6" aria-hidden="true" />
      </div>

      <h1 id={titleId} className="font-display text-lg font-bold mb-2">
        Convert Note to Folder
      </h1>
      <p className="text-xs text-[#c4c5d9] leading-relaxed mb-4">
        This will create a new folder in your StudyOS Library and move this note inside it.
        Your formatted text and images will be preserved.
      </p>

      <div className="mb-5">
        <label htmlFor={inputId} className="block text-xs font-semibold text-[#c4c5d9] mb-1.5">
          New Folder Name
        </label>
        <input
          id={inputId}
          type="text"
          value={folderName}
          onChange={(e) => setFolderName(e.target.value)}
          placeholder="Enter folder name..."
          className="w-full bg-[#131b2e] border border-[#434656]/40 rounded-xl px-3.5 py-2.5 text-sm text-[#dae2fd] focus:border-[#2e5bff] focus:outline-none"
        />
      </div>

      <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#434656]/25">
        <button
          type="button"
          disabled={busy}
          onClick={handleClose}
          className="px-4 py-2 rounded-xl text-xs font-semibold text-[#c4c5d9] hover:text-white hover:bg-[#2d3449]/50 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onConfirm(folderName.trim() || 'Untitled Folder');
            } finally {
              setBusy(false);
            }
          }}
          className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#2e5bff] text-white hover:bg-[#1e48e6] shadow-md cursor-pointer disabled:opacity-50"
        >
          {busy ? 'Converting...' : 'Convert to Folder'}
        </button>
      </div>
    </dialog>
  );
}

export function InsertImageModal({ open, onClose, onInsertFile, onInsertUrl }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const fileId = useId();
  const urlId = useId();
  const [imageUrl, setImageUrl] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleClose = () => {
    if (dialogRef.current) dialogRef.current.returnValue = '';
    setImageUrl('');
    onClose?.();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      className="w-full max-w-md rounded-3xl bg-[#222a3d] border border-[#434656]/50 text-[#dae2fd] p-6 shadow-2xl"
    >
      <div className="flex items-center justify-between mb-2">
        <h1 id={titleId} className="font-display text-lg font-bold flex items-center gap-2">
          <ImagePlus className="w-5 h-5 text-[#b8c3ff]" aria-hidden="true" />
          <span>Insert Image</span>
        </h1>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close dialog"
          className="p-1.5 rounded-xl text-[#8e90a2] hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <p className="text-xs text-[#c4c5d9] mb-4">
        Choose a local image file (PNG, JPG, GIF) or paste an image URL.
      </p>

      <div className="space-y-4 mb-6">
        <div>
          <label htmlFor={fileId} className="block text-xs font-semibold text-[#c4c5d9] mb-1.5">
            Upload Local Image (&lt; 2.5MB)
          </label>
          <input
            id={fileId}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onInsertFile(file);
                handleClose();
              }
            }}
            className="w-full text-xs text-[#c4c5d9] file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#2e5bff]/20 file:text-[#b8c3ff] hover:file:bg-[#2e5bff]/30"
          />
        </div>

        <div className="relative flex py-1 items-center">
          <div className="flex-grow border-t border-[#434656]/30" />
          <span className="flex-shrink mx-4 text-xs text-[#8e90a2]">OR</span>
          <div className="flex-grow border-t border-[#434656]/30" />
        </div>

        <div>
          <label htmlFor={urlId} className="block text-xs font-semibold text-[#c4c5d9] mb-1.5">
            Image URL
          </label>
          <input
            id={urlId}
            type="url"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="https://example.com/image.png"
            className="w-full bg-[#131b2e] border border-[#434656]/35 rounded-xl px-3 py-2 text-xs text-[#dae2fd] focus:border-[#2e5bff] focus:outline-none"
          />
        </div>

        <p className="text-[11px] text-[#c4c5d9]/70 italic">
          Tip: You can also copy any image and press <strong>Ctrl+V</strong> directly into the writing area!
        </p>
      </div>

      <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#434656]/25">
        <button
          type="button"
          onClick={handleClose}
          className="px-4 py-2 rounded-xl text-xs font-semibold text-[#c4c5d9] hover:text-white hover:bg-[#2d3449]/50 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!imageUrl.trim()}
          onClick={() => {
            if (imageUrl.trim()) {
              onInsertUrl(imageUrl.trim());
              handleClose();
            }
          }}
          className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#2e5bff] text-white hover:bg-[#1e48e6] shadow-md cursor-pointer disabled:opacity-50"
        >
          Insert Image
        </button>
      </div>
    </dialog>
  );
}
