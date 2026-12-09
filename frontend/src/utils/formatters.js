export function timeAgo(dateInput) {
  if (!dateInput) return 'just now';
  const seconds = Math.floor((Date.now() - new Date(dateInput).getTime()) / 1000);
  if (Number.isNaN(seconds) || seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(dateInput).toLocaleDateString();
}

export function formatShortDate(dateValue) {
  if (!dateValue) return 'Just now';
  try {
    return new Date(dateValue).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return 'Recent';
  }
}

export function getInitials(name, username) {
  const source = (name || username || 'U').trim();
  if (!source) return 'U';
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}
