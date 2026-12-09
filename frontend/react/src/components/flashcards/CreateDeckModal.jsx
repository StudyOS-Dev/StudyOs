import { useEffect, useId, useRef, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Sparkles,
  Layers,
  Loader2,
  Wand2,
} from 'lucide-react';
import {
  createFlashcardDeck,
  generateFlashcardDeck,
} from '../../services/flashcardService';
import { DECK_THEMES, SUBJECT_SUGGESTIONS } from '../../utils/themes';

const EMPTY_CARD = () => ({
  localId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  question: '',
  answer: '',
});

export default function CreateDeckModal({
  open,
  folders = [],
  defaultFolderId = '',
  initialMode = 'manual',
  onClose,
  onCreated,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const baseId = useId();

  const [mode, setMode] = useState(initialMode);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('DSA');
  const [colorTheme, setColorTheme] = useState('cobalt');
  const [folderId, setFolderId] = useState(defaultFolderId || '');
  const [cards, setCards] = useState([EMPTY_CARD(), EMPTY_CARD()]);

  const [aiTopic, setAiTopic] = useState('');
  const [aiMaterial, setAiMaterial] = useState('');
  const [aiCount, setAiCount] = useState(10);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setFolderId(defaultFolderId || '');
      setError('');
    }
  }, [open, initialMode, defaultFolderId]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const resetAndClose = () => {
    if (submitting) return;
    if (dialogRef.current) dialogRef.current.returnValue = '';
    setError('');
    onClose?.();
  };

  const handleAddCard = () => setCards((prev) => [...prev, EMPTY_CARD()]);
  const handleRemoveCard = (localId) =>
    setCards((prev) => (prev.length <= 1 ? prev : prev.filter((c) => c.localId !== localId)));
  const handleCardChange = (localId, field, value) =>
    setCards((prev) => prev.map((c) => (c.localId === localId ? { ...c, [field]: value } : c)));

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Please enter a deck title.');
      return;
    }

    const cleanedCards = cards
      .map((c) => ({ question: c.question.trim(), answer: c.answer.trim() }))
      .filter((c) => c.question || c.answer);

    if (cleanedCards.length === 0) {
      setError('Add at least one flashcard with a question and answer.');
      return;
    }

    const incompleteIdx = cleanedCards.findIndex((c) => !c.question || !c.answer);
    if (incompleteIdx !== -1) {
      setError(`Card ${incompleteIdx + 1} needs both a question and an answer.`);
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const created = await createFlashcardDeck({
        title: trimmedTitle,
        subject: subject.trim() || 'General',
        colorTheme,
        folderId: folderId || null,
        cards: cleanedCards,
      });

      setTitle('');
      setCards([EMPTY_CARD(), EMPTY_CARD()]);
      onCreated?.(created.deck || created);
    } catch (err) {
      setError(err.message || 'Failed to create flashcard deck.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAiSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    if (!aiTopic.trim() && !aiMaterial.trim()) {
      setError('Enter a topic or paste study material to generate flashcards.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const created = await generateFlashcardDeck({
        topic: aiTopic.trim(),
        subject: subject.trim() || undefined,
        materialText: aiMaterial.trim(),
        folderId: folderId || null,
        count: aiCount,
      });
      setAiTopic('');
      setAiMaterial('');
      onCreated?.(created.deck || created);
    } catch (err) {
      setError(err.message || 'Failed to generate flashcards.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={resetAndClose}
      onClick={(e) => {
        const dialog = dialogRef.current;
        if (!dialog || submitting) return;
        const r = dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
          resetAndClose();
        }
      }}
      className="w-full max-w-3xl rounded-3xl bg-[#131b2e] border border-[#434656]/50 text-[#dae2fd] p-0 shadow-2xl overflow-hidden"
    >
      <div className="flex flex-col max-h-[88dvh]">
        <div className="px-6 py-5 border-b border-[#434656]/30 flex items-center justify-between bg-[#171f33]/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#2e5bff] to-[#8b5cf6] flex items-center justify-center text-white shadow-lg">
              <Layers className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 id={titleId} className="font-display text-lg font-bold text-[#dae2fd]">
                Create Flashcard Deck
              </h1>
              <p className="text-xs text-[#8e90a2]">
                Build cards manually or synthesize a deck from a topic or notes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            disabled={submitting}
            aria-label="Close create deck dialog"
            className="p-2 rounded-xl text-[#8e90a2] hover:text-white hover:bg-[#2d3449]/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="px-6 pt-4 pb-2 flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMode('manual');
              setError('');
            }}
            className={`flex-1 py-2.5 px-4 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              mode === 'manual'
                ? 'bg-[#2e5bff] text-white shadow-md'
                : 'bg-[#171f33] text-[#c4c5d9] hover:text-white border border-[#434656]/30'
            }`}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Manual Deck Builder</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('ai');
              setError('');
            }}
            className={`flex-1 py-2.5 px-4 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              mode === 'ai'
                ? 'bg-gradient-to-r from-[#2e5bff] to-[#8b5cf6] text-white shadow-md'
                : 'bg-[#171f33] text-[#c4c5d9] hover:text-white border border-[#434656]/30'
            }`}
          >
            <Wand2 className="w-4 h-4" aria-hidden="true" />
            <span>Generate from Topic / Text</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {error && (
            <div
              role="alert"
              className="mb-4 px-4 py-3 rounded-2xl bg-[#93000a]/30 border border-[#ffb4ab]/40 text-[#ffdad6] text-xs font-medium"
            >
              {error}
            </div>
          )}

          {mode === 'manual' ? (
            <form id={`${baseId}-manual-form`} onSubmit={handleManualSubmit} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor={`${baseId}-title`} className="block text-xs font-semibold text-[#c4c5d9] mb-1.5">
                    Deck Title
                  </label>
                  <input
                    id={`${baseId}-title`}
                    type="text"
                    required
                    autoFocus
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Binary Trees"
                    className="w-full rounded-xl bg-[#171f33] border border-[#434656]/50 px-3.5 py-2.5 text-sm text-[#dae2fd] placeholder:text-[#8e90a2]/60 focus:border-[#2e5bff] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor={`${baseId}-subject`} className="block text-xs font-semibold text-[#c4c5d9] mb-1.5">
                    Subject / Topic
                  </label>
                  <input
                    id={`${baseId}-subject`}
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g., DSA, DBMS, Java, OS"
                    className="w-full rounded-xl bg-[#171f33] border border-[#434656]/50 px-3.5 py-2.5 text-sm text-[#dae2fd] placeholder:text-[#8e90a2]/60 focus:border-[#2e5bff] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {SUBJECT_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSubject(s)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                      subject === s
                        ? 'bg-[#2e5bff]/25 text-[#b8c3ff] border border-[#2e5bff]/60'
                        : 'bg-[#171f33] text-[#8e90a2] hover:text-[#dae2fd] border border-[#434656]/30'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div>
                  <label htmlFor={`${baseId}-folder`} className="block text-xs font-semibold text-[#c4c5d9] mb-1.5">
                    Link to Folder (Optional)
                  </label>
                  <select
                    id={`${baseId}-folder`}
                    value={folderId}
                    onChange={(e) => setFolderId(e.target.value)}
                    className="w-full rounded-xl bg-[#171f33] border border-[#434656]/50 px-3.5 py-2.5 text-sm text-[#dae2fd] focus:border-[#2e5bff] focus:outline-none"
                  >
                    <option value="">No folder (Standalone)</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#c4c5d9] mb-2">
                    Card Color Theme
                  </span>
                  <div className="flex items-center gap-2.5">
                    {Object.values(DECK_THEMES).map((theme) => (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => setColorTheme(theme.id)}
                        aria-label={`Select ${theme.label} theme`}
                        aria-pressed={colorTheme === theme.id}
                        className={`w-8 h-8 rounded-full bg-gradient-to-br ${theme.cardGradient} transition-transform cursor-pointer ${
                          colorTheme === theme.id
                            ? 'ring-2 ring-white ring-offset-2 ring-offset-[#131b2e] scale-110'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#b8c3ff]">
                    Flashcards ({cards.length})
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

                <div className="space-y-3">
                  {cards.map((card, idx) => (
                    <div
                      key={card.localId}
                      className="p-4 rounded-2xl bg-[#171f33]/90 border border-[#434656]/40 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#8e90a2]">Card #{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveCard(card.localId)}
                          disabled={cards.length <= 1}
                          aria-label={`Remove card ${idx + 1}`}
                          className="p-1.5 rounded-lg text-[#8e90a2] hover:text-[#ffb4ab] hover:bg-[#93000a]/20 disabled:opacity-30 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor={`${baseId}-q-${card.localId}`} className="block text-[11px] font-semibold text-[#c4c5d9] mb-1">
                            Question (Front)
                          </label>
                          <textarea
                            id={`${baseId}-q-${card.localId}`}
                            rows={2}
                            value={card.question}
                            onChange={(e) => handleCardChange(card.localId, 'question', e.target.value)}
                            placeholder="Enter question or concept..."
                            className="w-full rounded-xl bg-[#0b1326]/70 border border-[#434656]/40 px-3 py-2 text-xs text-[#dae2fd] placeholder:text-[#8e90a2]/50 focus:border-[#2e5bff] focus:outline-none resize-y"
                          />
                        </div>
                        <div>
                          <label htmlFor={`${baseId}-a-${card.localId}`} className="block text-[11px] font-semibold text-[#c4c5d9] mb-1">
                            Answer (Back)
                          </label>
                          <textarea
                            id={`${baseId}-a-${card.localId}`}
                            rows={2}
                            value={card.answer}
                            onChange={(e) => handleCardChange(card.localId, 'answer', e.target.value)}
                            placeholder="Enter concise answer..."
                            className="w-full rounded-xl bg-[#0b1326]/70 border border-[#434656]/40 px-3 py-2 text-xs text-[#dae2fd] placeholder:text-[#8e90a2]/50 focus:border-[#2e5bff] focus:outline-none resize-y"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </form>
          ) : (
            <form id={`${baseId}-ai-form`} onSubmit={handleAiSubmit} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-[#2e5bff]/10 border border-[#2e5bff]/30 flex items-start gap-3 text-xs text-[#c4c5d9]">
                <Sparkles className="w-4 h-4 text-[#b8c3ff] shrink-0 mt-0.5" aria-hidden="true" />
                <p>
                  Enter a study topic or paste lecture notes below. StudyOS synthesizes
                  structured Q&amp;A pairs using the configured AI service or built-in
                  simulated study parser.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor={`${baseId}-ai-topic`} className="block text-xs font-semibold text-[#c4c5d9] mb-1.5">
                    Topic / Deck Title
                  </label>
                  <input
                    id={`${baseId}-ai-topic`}
                    type="text"
                    autoFocus
                    value={aiTopic}
                    onChange={(e) => setAiTopic(e.target.value)}
                    placeholder="e.g., Binary Trees, DBMS Normalization, Java OOPs"
                    className="w-full rounded-xl bg-[#171f33] border border-[#434656]/50 px-3.5 py-2.5 text-sm text-[#dae2fd] placeholder:text-[#8e90a2]/60 focus:border-[#2e5bff] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor={`${baseId}-ai-count`} className="block text-xs font-semibold text-[#c4c5d9] mb-1.5">
                    Number of Cards
                  </label>
                  <select
                    id={`${baseId}-ai-count`}
                    value={aiCount}
                    onChange={(e) => setAiCount(Number(e.target.value))}
                    className="w-full rounded-xl bg-[#171f33] border border-[#434656]/50 px-3.5 py-2.5 text-sm text-[#dae2fd] focus:border-[#2e5bff] focus:outline-none"
                  >
                    <option value={5}>5 cards</option>
                    <option value={10}>10 cards</option>
                    <option value={15}>15 cards</option>
                    <option value={20}>20 cards</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor={`${baseId}-ai-subject`} className="block text-xs font-semibold text-[#c4c5d9] mb-1.5">
                    Subject (Optional)
                  </label>
                  <input
                    id={`${baseId}-ai-subject`}
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g., DSA"
                    className="w-full rounded-xl bg-[#171f33] border border-[#434656]/50 px-3.5 py-2.5 text-sm text-[#dae2fd] focus:border-[#2e5bff] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor={`${baseId}-ai-folder`} className="block text-xs font-semibold text-[#c4c5d9] mb-1.5">
                    Folder (Optional)
                  </label>
                  <select
                    id={`${baseId}-ai-folder`}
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
              </div>

              <div>
                <label htmlFor={`${baseId}-ai-material`} className="block text-xs font-semibold text-[#c4c5d9] mb-1.5">
                  Paste Study Material / Notes (Optional)
                </label>
                <textarea
                  id={`${baseId}-ai-material`}
                  rows={5}
                  value={aiMaterial}
                  onChange={(e) => setAiMaterial(e.target.value)}
                  placeholder="Paste definitions, bullet points, or lecture excerpts to turn into Q&A flashcards..."
                  className="w-full rounded-2xl bg-[#171f33] border border-[#434656]/50 px-3.5 py-3 text-sm text-[#dae2fd] placeholder:text-[#8e90a2]/50 focus:border-[#2e5bff] focus:outline-none resize-y"
                />
              </div>
            </form>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#434656]/30 bg-[#171f33]/80 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            disabled={submitting}
            onClick={resetAndClose}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold text-[#c4c5d9] hover:text-white hover:bg-[#2d3449]/60 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form={mode === 'manual' ? `${baseId}-manual-form` : `${baseId}-ai-form`}
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#2e5bff] to-[#5d4dff] hover:brightness-110 text-white text-sm font-semibold shadow-lg transition-all cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>{mode === 'ai' ? 'Creating your flashcards...' : 'Saving Deck...'}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>{mode === 'ai' ? 'Generate & Study' : 'Save & Study'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </dialog>
  );
}
