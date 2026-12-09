import { useEffect } from 'react';
import { timeAgo } from '../../utils/formatters';

export default function NotesEditor({
  noteId,
  title,
  initialContent,
  updatedAt,
  editorRef,
  titleInputRef,
  onTitleChange,
  onContentInput,
  onFlushSave,
  onSaveSelection,
  onPasteImageFile,
}) {
  // Load note HTML into contentEditable only when active note changes
  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = initialContent || '<p></p>';
    }
  }, [noteId, editorRef, initialContent]);

  const handlePaste = (e) => {
    const clipboardData = e.clipboardData || window.clipboardData;
    if (!clipboardData) return;

    const items = clipboardData.items || [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type && items[i].type.indexOf('image') !== -1) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          onPasteImageFile?.(file);
          return;
        }
      }
    }

    setTimeout(() => {
      onContentInput?.();
    }, 40);
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 md:px-12 py-8 flex justify-center">
      <div className="w-full max-w-3xl flex flex-col min-h-full">
        <label htmlFor="react-note-title" className="sr-only">
          Note title
        </label>
        <input
          id="react-note-title"
          ref={titleInputRef}
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          onBlur={onFlushSave}
          placeholder="Untitled Note"
          className="w-full bg-transparent border-none text-3xl md:text-5xl font-display font-bold text-[#dae2fd] focus:outline-none focus:ring-0 placeholder:text-[#c4c5d9]/30 mb-2 px-0 py-1"
        />

        <div className="flex items-center gap-3 text-xs text-[#c4c5d9]/60 mb-6 pb-3 border-b border-[#434656]/20">
          <span>Edited {timeAgo(updatedAt)}</span>
          <span>•</span>
          <span>StudyOS Smart Notes Document</span>
        </div>

        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          spellCheck
          role="textbox"
          aria-multiline="true"
          aria-label="Note content"
          onInput={onContentInput}
          onBlur={() => {
            onSaveSelection?.();
            onFlushSave?.();
          }}
          onKeyUp={onSaveSelection}
          onMouseUp={onSaveSelection}
          onFocus={onSaveSelection}
          onPaste={handlePaste}
          className="studyos-notes-editor flex-1 focus:outline-none text-[#dae2fd] text-base md:text-lg leading-relaxed min-h-[55vh] pb-32"
        />
      </div>
    </div>
  );
}
