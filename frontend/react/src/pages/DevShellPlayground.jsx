import { useState } from 'react';
import AppShell from '../components/layout/AppShell';
import FolderWorkspaceShell from '../components/layout/FolderWorkspaceShell';
import ModalDialog from '../components/common/ModalDialog';
import PromptDialog from '../components/common/PromptDialog';
import AppLink from '../components/routing/AppLink';
import { useToast } from '../context/ToastContext';

/**
 * Development-only verification playground for Phase 0 shared primitives and shells.
 * Excluded from production builds via `import.meta.env.DEV` guard in App.jsx.
 */
export default function DevShellPlayground() {
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);
  const [promptResult, setPromptResult] = useState('');
  const [folderIdInput, setFolderIdInput] = useState('');
  const [activeFolderId, setActiveFolderId] = useState('');
  const [activeTab, setActiveTab] = useState('chat');

  return (
    <AppShell
      activePage="dashboard"
      primaryAction={{
        label: 'Primary Action',
        onClick: () => toast.info('Sidebar primary action triggered'),
      }}
      headerLeftContent={
        <span className="font-display text-lg font-bold text-[#b8c3ff]">
          Phase 0 Dev Playground
        </span>
      }
    >
      <section className="glass-panel rounded-2xl p-6 space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-on-surface">
            Shared UI &amp; Routing Playground
          </h1>
          <p className="text-sm text-on-surface-variant mt-1">
            Verifies AppShell, ToastContext, ModalDialog, PromptDialog, AppLink, and FolderWorkspaceShell.
          </p>
        </div>

        {/* Toasts */}
        <div className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-outline">
            Toasts (Max 4, bottom-left)
          </h2>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => toast.success('Saved changes cleanly.')}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-primary-container text-on-primary-container cursor-pointer"
            >
              Toast Success
            </button>
            <button
              type="button"
              onClick={() => toast.error('Something went wrong while saving.')}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-error-container text-on-error-container cursor-pointer"
            >
              Toast Error
            </button>
            <button
              type="button"
              onClick={() => toast.info('Extraction queued in background.')}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-surface-container-highest text-on-surface cursor-pointer"
            >
              Toast Info
            </button>
          </div>
        </div>

        {/* Modals */}
        <div className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-outline">
            Modal &amp; Prompt Dialogs
          </h2>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-surface-container-highest border border-outline-variant/50 text-on-surface cursor-pointer"
            >
              Open ModalDialog
            </button>
            <button
              type="button"
              onClick={() => setPromptOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-surface-container-highest border border-outline-variant/50 text-on-surface cursor-pointer"
            >
              Open PromptDialog
            </button>
            {promptResult && (
              <span className="text-xs text-primary">
                Confirmed value: <strong>{promptResult}</strong>
              </span>
            )}
          </div>
        </div>

        {/* AppLink strangler demo */}
        <div className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-outline">
            AppLink Routing Demo
          </h2>
          <div className="flex flex-wrap gap-3 text-xs">
            <AppLink
              to="notes"
              className="px-3.5 py-2 rounded-xl bg-primary-container/20 border border-primary-container/40 text-primary font-semibold"
            >
              Migrated Route: Smart Notes (&lt;Link&gt;)
            </AppLink>
            <AppLink
              to="dashboard"
              className="px-3.5 py-2 rounded-xl bg-surface-container-highest border border-outline-variant/40 text-on-surface-variant font-semibold"
            >
              Legacy Route: Dashboard (&lt;a href&gt;)
            </AppLink>
          </div>
        </div>
      </section>

      {/* FolderWorkspaceShell preview */}
      <section className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-end gap-2.5">
            <div>
              <label
                htmlFor="dev-folder-id"
                className="block text-xs font-semibold text-on-surface-variant mb-1"
              >
                Folder ID for FolderWorkspaceShell
              </label>
              <input
                id="dev-folder-id"
                type="text"
                value={folderIdInput}
                onChange={(e) => setFolderIdInput(e.target.value)}
                placeholder="Paste a valid Mongo Folder ID..."
                className="w-72 bg-surface-container-low border border-outline-variant/50 rounded-xl px-3 py-2 text-xs text-on-surface"
              />
            </div>
            <button
              type="button"
              onClick={() => setActiveFolderId(folderIdInput.trim())}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-primary-container text-on-primary-container cursor-pointer"
            >
              Load Folder
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            {['chat', 'notes', 'resources', 'flashcards'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-2.5 py-1.5 rounded-lg capitalize cursor-pointer ${
                  activeTab === tab
                    ? 'bg-primary-container text-on-primary-container'
                    : 'bg-surface-container-highest text-on-surface-variant'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="h-[360px] rounded-xl overflow-hidden border border-outline-variant/40">
          <FolderWorkspaceShell folderId={activeFolderId} activeTab={activeTab}>
            <div className="flex-1 p-6 text-sm text-on-surface-variant">
              Sample workspace body for folder <code>{activeFolderId}</code> (tab: {activeTab}).
            </div>
          </FolderWorkspaceShell>
        </div>
      </section>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="ModalDialog Sample"
        size="md"
      >
        <div className="space-y-4 text-sm text-on-surface-variant">
          <p>
            Press Escape or click outside the dialog to dismiss. Focus restores automatically to the trigger button.
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-primary-container text-on-primary-container cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </ModalDialog>

      <PromptDialog
        open={promptOpen}
        title="Rename Folder"
        label="Folder Name"
        initialValue={promptResult || 'Algorithms'}
        placeholder="Enter folder name..."
        confirmLabel="Save Name"
        validate={(val) => {
          const clean = val.trim();
          if (!clean) return 'Folder name cannot be empty.';
          if (clean.length < 2) return 'Enter at least 2 characters.';
          return null;
        }}
        onConfirm={(val) => {
          const clean = val.trim();
          setPromptResult(clean);
          setPromptOpen(false);
          toast.success(`Renamed to "${clean}"`);
        }}
        onCancel={() => setPromptOpen(false)}
      />
    </AppShell>
  );
}
