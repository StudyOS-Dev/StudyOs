import React, { useEffect, useState } from 'react';
import ModalDialog from '../common/ModalDialog';
import { getNotesByFolder } from '../../services/notesService';
import { listResources } from '../../services/resourcesService';
import { extractNotePlainText } from '../../utils/sanitize';
import { getResourceAttachmentIcon } from './AttachmentPills';

const MAX_ATTACHMENTS = 15;

/**
 * Modal for selecting Folder Notes and Resources to attach to the active conversation.
 * Persists changes server-side via PUT /api/conversations/:id/attachments on Apply.
 */
export default function AttachmentsModal({
  open,
  folderId,
  initialAttachments,
  onSave,
  onClose,
  toast,
}) {
  const [activeTab, setActiveTab] = useState('notes');
  const [notes, setNotes] = useState([]);
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [stagedMap, setStagedMap] = useState(() => new Map());

  useEffect(() => {
    if (!open) return undefined;

    setActiveTab('notes');
    const nextMap = new Map();
    for (const att of initialAttachments || []) {
      if (att && att.type && att.itemId) {
        nextMap.set(`${att.type}:${att.itemId}`, { ...att });
      }
    }
    setStagedMap(nextMap);

    if (!folderId) return undefined;

    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);

    Promise.all([
      getNotesByFolder(folderId).catch(() => []),
      listResources(folderId, { signal: controller.signal }).catch(() => []),
    ]).then(([notesList, resourcesList]) => {
      if (cancelled) return;
      setNotes(Array.isArray(notesList) ? notesList : []);
      setResources(Array.isArray(resourcesList) ? resourcesList : []);
      setLoading(false);
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [open, folderId, initialAttachments]);

  const toggleItem = (type, itemId, name, mimeType) => {
    const key = `${type}:${itemId}`;
    setStagedMap((prev) => {
      const next = new Map(prev);
      if (next.has(key)) {
        next.delete(key);
        return next;
      }
      if (next.size >= MAX_ATTACHMENTS) {
        toast?.info(`You can attach up to ${MAX_ATTACHMENTS} context items per conversation.`);
        return prev;
      }
      next.set(key, { type, itemId, name, mimeType: mimeType || '' });
      return next;
    });
  };

  const handleApply = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await onSave(Array.from(stagedMap.values()));
    } finally {
      setSaving(false);
    }
  };

  const selectedCount = stagedMap.size;
  const activeTabClass =
    'flex-1 py-1.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-primary-container/20 text-primary border border-primary-container/40 transition-all cursor-pointer';
  const inactiveTabClass =
    'flex-1 py-1.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/40 border border-outline-variant/30 transition-all cursor-pointer';

  return (
    <ModalDialog open={open} onClose={saving ? undefined : onClose} size="md">
      <div className="flex flex-col max-h-[75vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20 mb-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary-container/20 text-primary flex items-center justify-center border border-primary-container/40">
              <span className="material-symbols-outlined text-[18px]">attachment</span>
            </div>
            <div>
              <h3 className="font-headline-md text-base font-bold text-on-surface">
                Attach Context
              </h3>
              <p className="text-[11px] text-on-surface-variant">
                Select folder notes and resources to guide AI responses.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close attach context modal"
            className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/50 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-2 mb-3 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('notes')}
            className={activeTab === 'notes' ? activeTabClass : inactiveTabClass}
          >
            <span className="material-symbols-outlined text-[15px]">description</span>
            <span>Notes</span>
            <span className="ml-1 px-1.5 py-0.5 rounded-full bg-primary/20 text-[10px]">
              {notes.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('resources')}
            className={activeTab === 'resources' ? activeTabClass : inactiveTabClass}
          >
            <span className="material-symbols-outlined text-[15px]">folder_shared</span>
            <span>Resources</span>
            <span className="ml-1 px-1.5 py-0.5 rounded-full bg-surface-variant text-[10px]">
              {resources.length}
            </span>
          </button>
        </div>

        {/* Content List */}
        <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-1.5">
          {loading ? (
            <div className="p-6 text-center text-xs text-on-surface-variant">
              {activeTab === 'notes'
                ? 'Loading folder notes...'
                : 'Loading folder resources...'}
            </div>
          ) : activeTab === 'notes' ? (
            notes.length === 0 ? (
              <div className="p-6 text-center text-xs text-on-surface-variant/70 border border-dashed border-outline-variant/30 rounded-xl my-2">
                <span className="material-symbols-outlined text-[24px] text-on-surface-variant/40 block mb-1">
                  note_stack
                </span>
                No notes found in this folder. Create notes in the Notes workspace to attach
                them as context.
              </div>
            ) : (
              notes.map((note) => {
                const noteId = String(note.id || note._id);
                const title = note.title || 'Untitled Note';
                const isChecked = stagedMap.has(`note:${noteId}`);
                const snippet = extractNotePlainText(note.content, 100);

                return (
                  <label
                    key={noteId}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${
                      isChecked
                        ? 'bg-primary-container/15 border-primary-container/50'
                        : 'bg-surface-variant/30 border-outline-variant/30 hover:border-outline-variant/60 hover:bg-surface-variant/50'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <span className="material-symbols-outlined text-[18px] text-primary shrink-0 mt-0.5">
                        description
                      </span>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-semibold text-on-surface truncate">
                          {title}
                        </h4>
                        <p className="text-[11px] text-on-surface-variant/70 truncate mt-0.5">
                          {snippet || 'Empty note content'}
                        </p>
                      </div>
                    </div>

                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleItem('note', noteId, title, 'text/html')}
                      className="form-checkbox rounded bg-surface-variant border-outline-variant text-primary-container focus:ring-primary w-4 h-4 cursor-pointer shrink-0"
                    />
                  </label>
                );
              })
            )
          ) : resources.length === 0 ? (
            <div className="p-6 text-center text-xs text-on-surface-variant/70 border border-dashed border-outline-variant/30 rounded-xl my-2">
              <span className="material-symbols-outlined text-[24px] text-on-surface-variant/40 block mb-1">
                upload_file
              </span>
              No resources uploaded to this folder. Upload documents in the Resources workspace
              to attach them as context.
            </div>
          ) : (
            resources.map((res) => {
              const resId = String(res.id || res._id);
              const resName = res.name || 'Untitled';
              const resMime = res.mimeType || res.type || '';
              const isChecked = stagedMap.has(`resource:${resId}`);
              const iconName = getResourceAttachmentIcon(resName);
              const ext = resName.includes('.')
                ? `.${resName.split('.').pop().toLowerCase()}`
                : '';
              const isExtractableText = ext === '.txt' || ext === '.md';

              return (
                <label
                  key={resId}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${
                    isChecked
                      ? 'bg-primary-container/15 border-primary-container/50'
                      : 'bg-surface-variant/30 border-outline-variant/30 hover:border-outline-variant/60 hover:bg-surface-variant/50'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span className="material-symbols-outlined text-[18px] text-primary shrink-0 mt-0.5">
                      {iconName}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-xs font-semibold text-on-surface truncate">
                          {resName}
                        </h4>
                        <span
                          className={`text-[9px] font-mono px-1 py-0.5 rounded ${
                            isExtractableText
                              ? 'bg-primary/20 text-primary'
                              : 'bg-surface-variant text-on-surface-variant'
                          }`}
                        >
                          {ext.toUpperCase().replace('.', '') || 'FILE'}
                        </span>
                      </div>
                      <p className="text-[11px] text-on-surface-variant/70 truncate mt-0.5">
                        {isExtractableText
                          ? 'Full text readable as context'
                          : 'Binary document: metadata included as reference'}
                      </p>
                    </div>
                  </div>

                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleItem('resource', resId, resName, resMime)}
                    className="form-checkbox rounded bg-surface-variant border-outline-variant text-primary-container focus:ring-primary w-4 h-4 cursor-pointer shrink-0"
                  />
                </label>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-outline-variant/20 flex items-center justify-between shrink-0 mt-3">
          <span className="text-xs text-on-surface-variant font-code-sm">
            {selectedCount} item{selectedCount !== 1 ? 's' : ''} selected (max {MAX_ATTACHMENTS})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-label-md text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleApply}
              className="px-5 py-2 rounded-xl text-xs font-label-md bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container transition-all shadow-md font-semibold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Apply Context'}
            </button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
