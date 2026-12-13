import React, { memo, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { render, typeset } from '../../utils/markdownRender';

const STRICT_OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

/**
 * Renders sanitized Markdown + KaTeX math + citation chips for an assistant message.
 * This is the ONLY component in the chat feature that uses dangerouslySetInnerHTML,
 * consuming solely DOMPurify-sanitized output from markdownRender.render().
 */
function AssistantContent({ content, citations = [], hideCitations = false }) {
  const contentRef = useRef(null);
  const navigate = useNavigate();

  const html = useMemo(() => {
    if (!content) return '';
    return render(content, { citations, hideCitations });
  }, [content, citations, hideCitations]);

  useEffect(() => {
    if (html && contentRef.current) {
      typeset(contentRef.current);
    }
  }, [html]);

  const handleClick = (e) => {
    const deckAnchor = e.target?.closest?.('a[data-deck-id]');
    if (!deckAnchor) return;
    const deckId = deckAnchor.getAttribute('data-deck-id') || '';
    if (STRICT_OBJECT_ID_RE.test(deckId)) {
      e.preventDefault();
      navigate(`/flashcards/study/${deckId}`);
    }
  };

  if (!html) {
    return <div className="chat-content leading-relaxed break-words" />;
  }

  return (
    <div
      ref={contentRef}
      onClick={handleClick}
      className="chat-content leading-relaxed break-words"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export default memo(AssistantContent);
