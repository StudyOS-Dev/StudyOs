/**
 * Complete static Tailwind class lookup for folder accents (no dynamic template strings).
 * Extracted from legacy dashboard.html and library.js folder cards so compiled Tailwind includes every class.
 */
export const FOLDER_THEMES = {
  primary: {
    cornerAccent: 'bg-primary/10',
    iconBg: 'bg-surface-variant text-primary',
    libraryIconBox: 'bg-[#1a2333] border-outline-variant/30 group-hover:bg-primary-container/20 group-hover:border-primary/30',
    libraryIconText: 'text-secondary',
  },
  emerald: {
    cornerAccent: 'bg-emerald-500/10 group-hover:bg-emerald-500/20',
    iconBg: 'bg-surface-variant text-emerald-400',
    libraryIconBox: 'bg-[#1a2333] border-emerald-500/30',
    libraryIconText: 'text-emerald-400',
  },
  blue: {
    cornerAccent: 'bg-blue-500/10 group-hover:bg-blue-500/20',
    iconBg: 'bg-surface-variant text-blue-400',
    libraryIconBox: 'bg-[#1a2333] border-blue-500/30',
    libraryIconText: 'text-blue-400',
  },
  purple: {
    cornerAccent: 'bg-purple-500/10 group-hover:bg-purple-500/20',
    iconBg: 'bg-surface-variant text-purple-400',
    libraryIconBox: 'bg-[#1a2333] border-purple-500/30',
    libraryIconText: 'text-purple-400',
  },
  orange: {
    cornerAccent: 'bg-orange-500/10 group-hover:bg-orange-500/20',
    iconBg: 'bg-surface-variant text-orange-400',
    libraryIconBox: 'bg-[#1a2333] border-orange-500/30',
    libraryIconText: 'text-orange-400',
  },
};

export function getFolderTheme(key = 'primary') {
  return FOLDER_THEMES[key] || FOLDER_THEMES.primary;
}
