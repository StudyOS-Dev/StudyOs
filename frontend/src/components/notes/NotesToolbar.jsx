import { useEffect, useRef, useState } from 'react';
import {
  Undo2,
  Redo2,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  List,
  ListOrdered,
  Quote,
  Minus,
  Image as ImageIcon,
  Smile,
  RemoveFormatting,
  Highlighter,
  Palette,
} from 'lucide-react';

const EMOJIS = [
  '📚', '💡', '📝', '🎯', '⭐', '🧠',
  '⚡', '🔍', '📌', '✅', '🚀', '🔥',
  '📖', '🧪', '📊', '🎓', '❓', '💻',
];

export default function NotesToolbar({ onCommand, onOpenImageModal }) {
  const [emojiOpen, setEmojiOpen] = useState(false);
  const emojiContainerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (emojiContainerRef.current && !emojiContainerRef.current.contains(e.target)) {
        setEmojiOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const iconBtnClass =
    'p-1.5 text-[#c4c5d9] hover:text-[#dae2fd] hover:bg-[#2d3449]/60 rounded-lg transition-colors cursor-pointer';

  return (
    <div className="border-b border-[#434656]/25 bg-[#171f33]/70 backdrop-blur-md px-4 py-2 flex items-center gap-1 md:gap-1.5 overflow-x-auto shrink-0 select-none">
      {/* History */}
      <div className="flex items-center gap-0.5 pr-1.5 border-r border-[#434656]/30">
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onCommand('undo');
          }}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          className={iconBtnClass}
        >
          <Undo2 className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onCommand('redo');
          }}
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
          className={iconBtnClass}
        >
          <Redo2 className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Block Format & Font Size */}
      <div className="flex items-center gap-1 pr-1.5 border-r border-[#434656]/30">
        <label htmlFor="notes-block-format" className="sr-only">
          Text style
        </label>
        <select
          id="notes-block-format"
          defaultValue="p"
          onChange={(e) => {
            const tag = e.target.value;
            onCommand('formatBlock', tag ? `<${tag}>` : '<p>');
          }}
          className="bg-[#131b2e] border border-[#434656]/35 rounded-lg px-2 py-1 text-xs text-[#dae2fd] focus:border-[#b8c3ff] focus:outline-none"
        >
          <option value="p">Normal text</option>
          <option value="h1">Heading 1</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
        </select>

        <label htmlFor="notes-font-size" className="sr-only">
          Font size
        </label>
        <select
          id="notes-font-size"
          defaultValue="3"
          onChange={(e) => onCommand('fontSize', e.target.value)}
          className="bg-[#131b2e] border border-[#434656]/35 rounded-lg px-2 py-1 text-xs text-[#dae2fd] focus:border-[#b8c3ff] focus:outline-none"
        >
          <option value="3">Normal (16px)</option>
          <option value="2">Small (14px)</option>
          <option value="4">Medium (18px)</option>
          <option value="5">Large (24px)</option>
          <option value="6">Huge (32px)</option>
        </select>
      </div>

      {/* Inline Styles */}
      <div className="flex items-center gap-0.5 pr-1.5 border-r border-[#434656]/30">
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onCommand('bold');
          }}
          title="Bold (Ctrl+B)"
          aria-label="Bold"
          className={iconBtnClass}
        >
          <Bold className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onCommand('italic');
          }}
          title="Italic (Ctrl+I)"
          aria-label="Italic"
          className={iconBtnClass}
        >
          <Italic className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onCommand('underline');
          }}
          title="Underline (Ctrl+U)"
          aria-label="Underline"
          className={iconBtnClass}
        >
          <Underline className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onCommand('strikeThrough');
          }}
          title="Strikethrough"
          aria-label="Strikethrough"
          className={iconBtnClass}
        >
          <Strikethrough className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Text & Highlight Colors */}
      <div className="flex items-center gap-1.5 pr-1.5 border-r border-[#434656]/30">
        <div className="flex items-center gap-1" title="Text Color">
          <Palette className="w-4 h-4 text-[#c4c5d9]" aria-hidden="true" />
          <label htmlFor="notes-text-color" className="sr-only">
            Text color
          </label>
          <select
            id="notes-text-color"
            defaultValue="#dae2fd"
            onChange={(e) => onCommand('foreColor', e.target.value)}
            className="bg-[#131b2e] border border-[#434656]/35 rounded-lg px-1.5 py-1 text-xs text-[#dae2fd] focus:border-[#b8c3ff] focus:outline-none"
          >
            <option value="#dae2fd">Default</option>
            <option value="#b8c3ff">Blue</option>
            <option value="#4ade80">Green</option>
            <option value="#fbbf24">Amber</option>
            <option value="#f87171">Red</option>
            <option value="#c084fc">Purple</option>
          </select>
        </div>

        <div className="flex items-center gap-1" title="Highlight Color">
          <Highlighter className="w-4 h-4 text-[#c4c5d9]" aria-hidden="true" />
          <label htmlFor="notes-highlight-color" className="sr-only">
            Highlight color
          </label>
          <select
            id="notes-highlight-color"
            defaultValue="transparent"
            onChange={(e) => onCommand('hiliteColor', e.target.value)}
            className="bg-[#131b2e] border border-[#434656]/35 rounded-lg px-1.5 py-1 text-xs text-[#dae2fd] focus:border-[#b8c3ff] focus:outline-none"
          >
            <option value="transparent">None</option>
            <option value="#3b82f6">Blue Tint</option>
            <option value="#10b981">Green Tint</option>
            <option value="#f59e0b">Yellow Tint</option>
            <option value="#ef4444">Rose Tint</option>
            <option value="#8b5cf6">Purple Tint</option>
          </select>
        </div>
      </div>

      {/* Alignments */}
      <div className="flex items-center gap-0.5 pr-1.5 border-r border-[#434656]/30">
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onCommand('justifyLeft');
          }}
          title="Align Left"
          aria-label="Align Left"
          className={iconBtnClass}
        >
          <AlignLeft className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onCommand('justifyCenter');
          }}
          title="Align Center"
          aria-label="Align Center"
          className={iconBtnClass}
        >
          <AlignCenter className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onCommand('justifyRight');
          }}
          title="Align Right"
          aria-label="Align Right"
          className={iconBtnClass}
        >
          <AlignRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Lists & Blocks */}
      <div className="flex items-center gap-0.5 pr-1.5 border-r border-[#434656]/30">
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onCommand('insertUnorderedList');
          }}
          title="Bulleted List"
          aria-label="Bulleted List"
          className={iconBtnClass}
        >
          <List className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onCommand('insertOrderedList');
          }}
          title="Numbered List"
          aria-label="Numbered List"
          className={iconBtnClass}
        >
          <ListOrdered className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onCommand('formatBlock', 'blockquote');
          }}
          title="Quote Block"
          aria-label="Quote Block"
          className={iconBtnClass}
        >
          <Quote className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onCommand('insertHorizontalRule');
          }}
          title="Horizontal Divider"
          aria-label="Horizontal Divider"
          className={iconBtnClass}
        >
          <Minus className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Media, Emoji, Clear Formatting */}
      <div ref={emojiContainerRef} className="flex items-center gap-0.5 relative">
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onOpenImageModal();
          }}
          title="Insert Image (Upload or URL)"
          aria-label="Insert Image"
          className="p-1.5 text-[#c4c5d9] hover:text-[#b8c3ff] hover:bg-[#2d3449]/60 rounded-lg transition-colors cursor-pointer"
        >
          <ImageIcon className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setEmojiOpen((v) => !v)}
          title="Insert Emoji"
          aria-label="Insert Emoji"
          aria-expanded={emojiOpen}
          className="p-1.5 text-[#c4c5d9] hover:text-[#b8c3ff] hover:bg-[#2d3449]/60 rounded-lg transition-colors cursor-pointer"
        >
          <Smile className="w-4 h-4" aria-hidden="true" />
        </button>

        {emojiOpen && (
          <div className="fixed sm:absolute left-4 sm:left-0 top-28 sm:top-10 bg-[#222a3d]/95 backdrop-blur-xl border border-[#434656]/50 rounded-xl p-3 shadow-2xl z-50 grid grid-cols-6 gap-2 w-56 text-lg">
            {EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  onCommand('insertText', emoji);
                  setEmojiOpen(false);
                }}
                className="hover:scale-125 transition-transform p-1 cursor-pointer"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onCommand('removeFormat');
          }}
          title="Clear Formatting"
          aria-label="Clear Formatting"
          className={iconBtnClass}
        >
          <RemoveFormatting className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
