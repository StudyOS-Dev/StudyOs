export function sanitizeHTML(dirtyHtml) {
  if (!dirtyHtml || typeof dirtyHtml !== 'string') return '';
  if (typeof document === 'undefined') {
    return dirtyHtml
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/\bon\w+\s*=\s*(["'][^"']*["']|[^\s>]+)/gi, '');
  }

  const temp = document.createElement('div');
  temp.innerHTML = dirtyHtml;

  const dangerous = temp.querySelectorAll(
    'script, iframe, object, embed, applet, meta, link'
  );
  dangerous.forEach((el) => el.remove());

  const all = temp.querySelectorAll('*');
  all.forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      const name = (attr.name || '').toLowerCase();
      const val = (attr.value || '').toLowerCase().trim();
      if (name.startsWith('on') || val.startsWith('javascript:')) {
        el.removeAttribute(attr.name);
      }
    });
  });

  return temp.innerHTML;
}

export function stripHtmlToText(html) {
  if (!html || typeof html !== 'string') return '';
  if (typeof document === 'undefined') {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const temp = document.createElement('div');
  temp.innerHTML = html;
  return (temp.textContent || temp.innerText || '').trim();
}

export function htmlToMarkdown(html) {
  let md = html || '';
  md = md.replace(/<h1>(.*?)<\/h1>/gi, '# $1\n\n');
  md = md.replace(/<h2>(.*?)<\/h2>/gi, '## $1\n\n');
  md = md.replace(/<h3>(.*?)<\/h3>/gi, '### $1\n\n');
  md = md.replace(/<strong>(.*?)<\/strong>/gi, '**$1**');
  md = md.replace(/<b>(.*?)<\/b>/gi, '**$1**');
  md = md.replace(/<em>(.*?)<\/em>/gi, '*$1*');
  md = md.replace(/<i>(.*?)<\/i>/gi, '*$1*');
  md = md.replace(/<u>(.*?)<\/u>/gi, '$1');
  md = md.replace(/<p>(.*?)<\/p>/gi, '$1\n\n');
  md = md.replace(/<li>(.*?)<\/li>/gi, '- $1\n');
  md = md.replace(/<\/?[uo]l>/gi, '\n');
  md = md.replace(/<blockquote>(.*?)<\/blockquote>/gi, '> $1\n\n');
  md = md.replace(/<hr\s*\/?>/gi, '---\n\n');
  md = md.replace(/&nbsp;/g, ' ');
  return stripHtmlToText(md);
}

export function sanitizeFilename(name) {
  return (name || 'note').replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 40);
}
