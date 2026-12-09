import { useEffect, useId, useRef, useState } from 'react';
import { X, Plus, Trash2, Save, Loader2, Pencil } from 'lucide-react';
import { updateFlashcardDeck } from '../../services/flashcardService';
import { DECK_THEMES } from '../../utils/themes';

export default function EditDeckModal({
  open,
  deck,
  folders = [],
  includeCards = true,
  onClose,
  onUpdated,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const baseId = useId();

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('General');
  const [colorTheme, setColorTheme] = useState('cobalt');
  const [folderId, setFolderId] = useState('');
  const [cards, setCards] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && deck) {
      setTitle(deck.title || '');
      setSubject(deck.subject || 'General');
      setColorTheme(deck.colorTheme || 'cobalt');
      setFolderId(deck.folderId || '');
      setCards(
        Array.isArray(deck.cards)
          ? deck.cards.map((c) => ({ ...c, localId: c.id || Math.random().toString(36).slice(2) }))
          : []
      );
      setError('');
    }
  }, [open, deck]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleClose = () => {
    if (saving) return;
    if (dialogRef.current) dialogRef.current.returnValue = '';
    onClose?.();
  };

  const handleAddCard = () => {
    setCards((prev) => [
      ...prev,
      {
        localId: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        question: '',
        answer: '',
        status: 'unreviewed',
      },
    ]);
  };

  const handleRemoveCard = (localId) => setCards((prev) => prev.filter((c) => c.localId !== localId));
  const handleCardChange = (localId, field, value) =>
    setCards((prev) => prev.map((c) => (c.localId === localId ? { ...c, [field]: value } : c)));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!deck || saving) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Deck title cannot be empty.');
      return;
    }

    const payload = {
      title: trimmedTitle,
      subject: subject.trim() || 'General',
      colorTheme,
      folderId: folderId || null,
    };

    if (includeCards) {
      const cleanedCards = cards
        .map((c) => ({
          id: c.id,
          question: (c.question || '').trim(),
          answer: (c.answer || '').trim(),
          status: c.status || 'unreviewed',
          lastReviewedAt: c.lastReviewedAt || null,
        }))
        .filter((c) => c.question || c.answer);

      const incompleteIdx = cleanedCards.findIndex((c) => !c.question || !c.answer);
      if (incompleteIdx !== -1) {
        setError(`Card ${incompleteIdx + 1} needs both a question and an answer.`);
        return;
      }
      payload.cards = cleanedCards;
    }

    setSaving(true);
    setError('');
    try {
      const res = await updateFlashcardDeck(deck.id, payload);
      onUpdated?.(res.deck || res);
    } catch (err) {
      setError(err.message || 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      onClick={(e) => {
        const dialog = dialogRef.current;
        if (!dialog || saving) return;
        const r = dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
          handleClose();
        }
      }}
      className={`w-full ${includeCards ? 'max-w-3xl' : 'max-w-lg'} rounded-3xl bg-[#131b2e] border border-[#434656]/50 text-[#dae2fd] p-0 shadow-2xl overflow-hidden`}
    >
      <div className="flex flex-col max-h-[88dvh]">
        <div className="px-6 py-5 border-b border-[#434656]/30 flex items-center justify-between bg-[#171f33]/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#2e5bff]/20 border border-[#2e5bff]/40 flex items-center justify-center text-[#b8c3ff]">
              <Pencil className="w-4 h-4" aria-hidden="true" />
            </div>
            <h1 id={titleId} className="font-display text-lg font-bold text-[#dae2fd]">
              {includeCards ? 'Edit Deck & Flashcards' : 'Rename Deck'}
            </h1>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={saving}
            aria-label="Close edit dialog"
            className="p-2 rounded-xl text-[#8e90a2] hover:text-white hover:bg-[#2d3449]/60 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form id={`${baseId}-edit-form`} onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="px-4 py-3 rounded-2xl bg-[#93000a]/30 border border-[#ffb4ab]/40 text-[#ffdad6] text-xs font-medium"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={`${baseId}-title`} className="block text-xs font-semibold text-[#c4c5d9] mb-1.5">
                Deck Title
              </label>
              <input
                id={`${baseId}-title`}
                type="text"
                autoFocus
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl bg-[#171f33] border border-[#434656]/50 px-3.5 py-2.5 text-sm text-[#dae2fd] focus:border-[#2e5bff] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-subject`} className="block text-xs font-semibold text-[#c4c5d9] mb-1.5">
                Subject
              </label>
              <input
                id={`${baseId}-subject`}
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-xl bg-[#171f33] border border-[#434656]/50 px-3.5 py-2.5 text-sm text-[#dae2fd] focus:border-[#2e5bff] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label htmlFor={`${baseId}-folder`} className="block text-xs font-semibold text-[#c4c5d9] mb-1.5">
                Folder
              </label>
              <select
                id={`${baseId}-folder`}
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="w-full rounded-xl bg-[#171f33] border border-[#434656]/50 px-3.5 py-2.5 text-sm text-[#dae2fd] focus:border-[#2e5bff] focus:outline-none"
              >
                <option value="">No folder</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#c4c5d9] mb-2">Color Theme</span>
              <div className="flex items-center gap-2">
                {Object.values(DECK_THEMES).map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => setColorTheme(theme.id)}
                    aria-label={`Select ${theme.label} theme`}
                    aria-pressed={colorTheme === theme.id}
                    className={`w-7 h-7 rounded-full bg-gradient-to-br ${theme.cardGradient} cursor-pointer ${
                      colorTheme === theme.id
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-[#131b2e] scale-110'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {includeCards && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#b8c3ff]">
                  Cards ({cards.length})
                </span>
                <button
                  type="button"
                  onClick={handleAddCard}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#222a3d] hover:bg-[#2e5bff] text-xs font-semibold text-[#dae2fd] hover:text-white transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Card</span>
                </button>
              </div>

              {cards.map((card, idx) => (
                <div
                  key={card.localId}
                  className="p-4 rounded-2xl bg-[#171f33]/90 border border-[#434656]/40 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#8e90a2]">Card #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveCard(card.localId)}
                      aria-label={`Delete card ${idx + 1}`}
                      className="p-1.5 rounded-lg text-[#8e90a2] hover:text-[#ffb4ab] hover:bg-[#93000a]/20 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor={`${baseId}-q-${card.localId}`} className="block text-[11px] font-semibold text-[#c4c5d9] mb-1">
                        Question
                      </label>
                      <textarea
                        id={`${baseId}-q-${card.localId}`}
                        rows={2}
                        value={card.question}
                        onChange={(e) => handleCardChange(card.localId, 'question', e.target.value)}
                        className="w-full rounded-xl bg-[#0b1326]/70 border border-[#434656]/40 px-3 py-2 text-xs text-[#dae2fd] focus:border-[#2e5bff] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor={`${baseId}-a-${card.localId}`} className="block text-[11px] font-semibold text-[#c4c5d9] mb-1">
                        Answer
                      </label>
                      <textarea
                        id={`${baseId}-a-${card.localId}`}
                        rows={2}
                        value={card.answer}
                        onChange={(e) => handleCardChange(card.localId, 'answer', e.target.value)}
                        className="w-full rounded-xl bg-[#0b1326]/70 border border-[#434656]/40 px-3 py-2 text-xs text-[#dae2fd] focus:border-[#2e5bff] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </form>

        <div className="px-6 py-4 border-t border-[#434656]/30 bg-[#171f33]/80 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={handleClose}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold text-[#c4c5d9] hover:text-white hover:bg-[#2d3449]/60 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form={`${baseId}-edit-form`}
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2e5bff] hover:bg-[#1e48e6] text-white text-sm font-semibold shadow-lg cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Save className="w-4 h-4" aria-hidden="true" />}
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
