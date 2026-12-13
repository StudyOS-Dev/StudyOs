import React, { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import FolderWorkspaceShell from '../components/layout/FolderWorkspaceShell';
import ConfirmDialog from '../components/common/ConfirmDialog';
import PromptDialog from '../components/common/PromptDialog';
import ConversationSidebar from '../components/chat/ConversationSidebar';
import MessageList from '../components/chat/MessageList';
import Composer from '../components/chat/Composer';
import AttachmentsModal from '../components/chat/AttachmentsModal';
import { useToast } from '../context/ToastContext';
import { useConversations } from '../hooks/useConversations';
import { useChatStream } from '../hooks/useChatStream';

const QUICK_CHIPS = [
  {
    label: '⚡ Summarize Notes',
    prompt: 'Summarize key takeaways for this folder.',
  },
  {
    label: '🗂️ Key Flashcards',
    prompt: 'Generate key flashcards and definitions for this topic.',
  },
  {
    label: '📐 Explain Concepts',
    prompt: 'Explain the foundational concepts step-by-step.',
  },
];

/**
 * Folder AI Chat page (/folder, /folder.html) ported from legacy folder.html/js.
 * Preserves conversation sidebar, SSE streaming with throttled Markdown+KaTeX rendering,
 * citation chips/Sources footer, Stop/Retry, Attachments modal, and Flashcards-from-chat flow.
 */
export default function FolderChat() {
  const [searchParams] = useSearchParams();
  const folderId = searchParams.get('id');
  const requestedConvId = searchParams.get('conv');
  const toast = useToast();

  const [folder, setFolder] = useState(null);
  const [renameTarget, setRenameTarget] = useState(null);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);

  const handleLoadError = useCallback(
    (msg) => {
      toast.error(msg);
    },
    [toast]
  );

  const {
    conversations,
    activeConversation,
    activeConversationId,
    loadingList,
    loadingMessages,
    selectConversation,
    createNewConversation,
    renameConversation,
    deleteConversation,
    saveAttachments,
    invalidateConversationMessages,
    applyConversationMessages,
  } = useConversations(folderId, {
    initialConvId: requestedConvId,
    onError: handleLoadError,
  });

  const {
    isResponding,
    isStreamingActive,
    streamingBubble,
    optimisticUserMsg,
    typingIndicatorText,
    errorBanner,
    flashcardErrorText,
    submitMessage,
    stopStream,
    abortActiveStream,
    retryErrorPrompt,
  } = useChatStream({
    folderId,
    activeConversationId,
    applyConversationMessages,
    invalidateConversationMessages,
    toast,
  });

  const handleSelectConversation = useCallback(
    async (convId) => {
      if (convId === activeConversationId) return;
      if (isStreamingActive) {
        abortActiveStream({ invalidate: true });
      }
      await selectConversation(convId);
    },
    [activeConversationId, isStreamingActive, abortActiveStream, selectConversation]
  );

  const handleNewChat = useCallback(async () => {
    if (!folderId || isResponding) return;
    try {
      await createNewConversation();
    } catch (err) {
      toast.error(err?.message || 'Failed to create conversation');
    }
  }, [folderId, isResponding, createNewConversation, toast]);

  const handleOpenRename = useCallback(
    (convId) => {
      const target =
        conversations.find((c) => c.id === convId) ||
        (activeConversation && activeConversation.id === convId
          ? activeConversation
          : null);
      if (target) {
        setRenameTarget(target);
      }
    },
    [conversations, activeConversation]
  );

  const handleConfirmRename = async (rawValue) => {
    if (!renameTarget) return;
    const trimmed = String(rawValue || '').trim();
    const targetId = renameTarget.id;
    const prevTitle = renameTarget.title;
    setRenameTarget(null);

    if (!trimmed || trimmed === prevTitle) return;

    try {
      await renameConversation(targetId, trimmed);
      toast.success('Conversation renamed successfully');
    } catch (err) {
      toast.error(err?.message || 'Failed to rename conversation');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId || deleting) return;
    const idToDelete = deleteTargetId;
    setDeleting(true);
    try {
      if (idToDelete === activeConversationId && isStreamingActive) {
        abortActiveStream({ invalidate: false });
      }
      await deleteConversation(idToDelete);
      setDeleteTargetId(null);
      toast.info('Conversation deleted');
    } catch (err) {
      toast.error(err?.message || 'Failed to delete conversation');
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveAttachments = async (nextAttachments) => {
    if (!activeConversationId) return;
    try {
      await saveAttachments(activeConversationId, nextAttachments);
      setAttachmentsOpen(false);
      toast.success(
        `Context updated (${nextAttachments.length} item${
          nextAttachments.length !== 1 ? 's' : ''
        })`
      );
    } catch (err) {
      toast.error(err?.message || 'Failed to update attachments');
    }
  };

  const handleRemoveAttachment = useCallback(
    async (itemId, type) => {
      if (!activeConversation) return;
      const updated = (activeConversation.attachments || []).filter(
        (a) => !(a.itemId === itemId && a.type === type)
      );
      try {
        await saveAttachments(activeConversation.id, updated);
        toast.info('Context attachment removed');
      } catch (err) {
        toast.error(err?.message || 'Failed to remove attachment');
      }
    },
    [activeConversation, saveAttachments, toast]
  );

  const handleQuickPrompt = useCallback(
    (prompt) => {
      if (!prompt || isResponding || !activeConversationId) return;
      submitMessage(prompt);
    },
    [isResponding, activeConversationId, submitMessage]
  );

  const activeTitle = activeConversation?.title || 'New Chat';
  const attachments = activeConversation?.attachments || [];
  const messages = activeConversation?.messages || [];

  return (
    <FolderWorkspaceShell
      folderId={folderId}
      activeTab="chat"
      onFolderLoaded={setFolder}
    >
      <main className="flex-1 min-h-0 w-full p-3 md:p-4 lg:p-5 flex flex-col lg:flex-row gap-4 overflow-hidden max-w-[1800px] mx-auto">
        {/* Left Column: Conversations History */}
        <ConversationSidebar
          folderId={folderId}
          conversations={conversations}
          activeConversationId={activeConversationId}
          loadingList={loadingList}
          isResponding={isResponding}
          onNewChat={handleNewChat}
          onSelectConversation={handleSelectConversation}
          onRenameConversation={handleOpenRename}
          onDeleteConversation={setDeleteTargetId}
        />

        {/* Right Column: Unified AI Chat Canvas */}
        <section className="flex-1 min-h-0 flex flex-col h-full glass-panel rounded-2xl border border-primary-container/40 shadow-[0_0_35px_rgba(46,91,255,0.08)] overflow-hidden relative">
          {/* Chat Canvas Header */}
          <div className="px-4 py-3 border-b border-outline-variant/30 bg-surface/75 backdrop-blur-md flex justify-between items-center z-10 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-primary-container/20 flex items-center justify-center border border-primary-container/50 text-primary shadow-inner shrink-0">
                <span className="material-symbols-outlined text-[18px]">smart_toy</span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-headline-md text-xs md:text-sm font-semibold text-on-surface truncate">
                    StudyOS AI Assistant
                  </h3>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-primary-container/20 text-primary border border-primary-container/30 uppercase tracking-wider shrink-0">
                    Gemini AI
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!activeConversation}
                  onClick={() => activeConversation && handleOpenRename(activeConversation.id)}
                  title="Click to rename conversation"
                  className="text-[11px] font-code-sm text-primary flex items-center gap-1 cursor-pointer hover:opacity-80 transition-opacity disabled:opacity-50 text-left"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-primary-container animate-pulse shrink-0" />
                  <span className="truncate max-w-[280px]">
                    {activeConversation ? activeTitle : 'Active Conversation'}
                  </span>
                </button>
              </div>
            </div>

            {/* Chat Header Controls */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={!activeConversation}
                onClick={() => activeConversation && handleOpenRename(activeConversation.id)}
                title="Rename current conversation"
                className="p-1.5 text-on-surface-variant hover:text-primary hover:bg-surface-variant/50 rounded-lg transition-colors text-xs flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span className="material-symbols-outlined text-[18px]">edit</span>
                <span className="hidden sm:inline">Rename</span>
              </button>

              <button
                type="button"
                disabled={!activeConversation || isResponding}
                onClick={() => activeConversation && setDeleteTargetId(activeConversation.id)}
                title="Delete current conversation"
                className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error-container/20 rounded-lg transition-colors text-xs flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span className="material-symbols-outlined text-[18px]">delete</span>
                <span className="hidden sm:inline">Delete</span>
              </button>
            </div>
          </div>

          {/* Quick Action Suggestion Chips Bar */}
          <div className="px-4 py-2 bg-surface-container-lowest/50 border-b border-outline-variant/20 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0 z-10">
            <span className="text-[11px] font-code-sm text-on-surface-variant/70 shrink-0 flex items-center gap-1">
              <span className="material-symbols-outlined text-[13px]">bolt</span> Quick:
            </span>
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={!activeConversation || isResponding}
                onClick={() => handleQuickPrompt(chip.prompt)}
                className="px-2.5 py-1 rounded-full text-xs font-code-sm bg-surface-variant/50 hover:bg-primary-container/20 text-on-surface-variant hover:text-primary border border-outline-variant/30 hover:border-primary-container/40 transition-all shrink-0 flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>{chip.label}</span>
              </button>
            ))}
          </div>

          {/* Scrollable AI Chat Stream */}
          <MessageList
            conversationId={activeConversationId}
            folderName={folder?.name}
            messages={messages}
            loadingMessages={loadingMessages}
            isStreamingActive={isStreamingActive}
            optimisticUserMsg={optimisticUserMsg}
            streamingBubble={streamingBubble}
            typingIndicatorText={typingIndicatorText}
            errorBanner={errorBanner}
            flashcardErrorText={flashcardErrorText}
            onSelectPrompt={handleQuickPrompt}
            onRetryError={retryErrorPrompt}
          />

          {/* Composer & Attachment Pills */}
          <Composer
            attachments={attachments}
            isResponding={isResponding}
            isStreamingActive={isStreamingActive}
            disabledNoConv={!activeConversationId}
            onSubmit={submitMessage}
            onStop={stopStream}
            onOpenAttachments={() => setAttachmentsOpen(true)}
            onRemoveAttachment={handleRemoveAttachment}
          />
        </section>
      </main>

      {/* Attachments Selection Modal */}
      <AttachmentsModal
        open={attachmentsOpen}
        folderId={folderId}
        initialAttachments={attachments}
        onSave={handleSaveAttachments}
        onClose={() => setAttachmentsOpen(false)}
        toast={toast}
      />

      {/* Rename Conversation Dialog */}
      <PromptDialog
        open={Boolean(renameTarget)}
        title="Rename Conversation"
        label="Conversation Title"
        initialValue={renameTarget?.title || ''}
        placeholder="e.g., Biology Review Session"
        confirmLabel="Rename"
        cancelLabel="Cancel"
        validate={(val) => {
          const trimmed = val ? val.trim() : '';
          if (!trimmed) return 'Title cannot be empty.';
          if (trimmed.length > 120) return 'Title cannot exceed 120 characters.';
          return null;
        }}
        onConfirm={handleConfirmRename}
        onCancel={() => setRenameTarget(null)}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title="Delete Chat?"
        message="Are you sure you want to delete this conversation? This action cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        destructive
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          if (!deleting) setDeleteTargetId(null);
        }}
      />
    </FolderWorkspaceShell>
  );
}
