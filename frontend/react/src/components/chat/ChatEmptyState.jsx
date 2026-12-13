import React, { memo } from 'react';

const EMPTY_PROMPTS = [
  {
    prompt: 'Summarize the core takeaways for this folder.',
    title: '⚡ Summarize Notes',
    subtitle: 'Get a concise study outline',
  },
  {
    prompt: 'Generate key flashcards and definitions for this topic.',
    title: '🗂️ Key Flashcards',
    subtitle: 'Build an active-recall deck',
  },
];

/**
 * Empty state displayed when the active conversation has no messages yet.
 */
function ChatEmptyState({ folderName, onSelectPrompt }) {
  const displayFolder = folderName || 'this workspace';

  return (
    <div className="flex flex-col items-center justify-center my-auto py-12 text-center max-w-md mx-auto">
      <div className="w-14 h-14 rounded-2xl bg-primary-container/20 border border-primary-container/40 flex items-center justify-center text-primary mb-4 shadow-sm">
        <span className="material-symbols-outlined text-[30px]">smart_toy</span>
      </div>

      <h3 className="font-headline-md text-base font-bold text-on-surface mb-1">
        StudyOS AI Tutor — {displayFolder}
      </h3>

      <p className="text-xs text-on-surface-variant leading-relaxed mb-6">
        Ask questions, review key concepts, generate flashcards, or attach your notes and
        resources as context.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full text-left">
        {EMPTY_PROMPTS.map((item) => (
          <button
            key={item.prompt}
            type="button"
            onClick={() => onSelectPrompt?.(item.prompt)}
            className="p-3 rounded-xl bg-surface-container-low/70 hover:bg-surface-container-high border border-outline-variant/30 hover:border-primary/50 text-xs transition-all text-on-surface cursor-pointer"
          >
            <span className="text-primary font-semibold block mb-0.5">{item.title}</span>
            <span className="text-[11px] text-on-surface-variant">{item.subtitle}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default memo(ChatEmptyState);
