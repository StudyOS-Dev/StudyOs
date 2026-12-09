/**
 * Curated Dribbble-inspired vibrant color palettes for StudyOS Flashcards
 * harmonized with StudyOS's deep midnight-blue workspace.
 */
export const DECK_THEMES = {
  cobalt: {
    id: 'cobalt',
    label: 'Electric Cobalt',
    cardGradient: 'from-[#2e5bff] via-[#3b6bff] to-[#5d4dff]',
    softBg: 'from-[#2e5bff]/20 via-[#3b6bff]/10 to-[#171f33]',
    pillBg: 'bg-[#2e5bff]/20 text-[#b8c3ff] border-[#2e5bff]/40',
    glow: 'shadow-[0_18px_45px_-12px_rgba(46,91,255,0.45)]',
    hoverGlow: 'hover:shadow-[0_18px_45px_-12px_rgba(46,91,255,0.45)]',
    ringColor: '#5c85ff',
    accentHex: '#2e5bff',
    dotClass: 'bg-[#2e5bff]',
  },
  coral: {
    id: 'coral',
    label: 'Sunset Coral',
    cardGradient: 'from-[#ff6b4a] via-[#ff7f50] to-[#ff4d79]',
    softBg: 'from-[#ff6b4a]/20 via-[#ff4d79]/10 to-[#171f33]',
    pillBg: 'bg-[#ff6b4a]/20 text-[#ffb4a2] border-[#ff6b4a]/40',
    glow: 'shadow-[0_18px_45px_-12px_rgba(255,107,74,0.42)]',
    hoverGlow: 'hover:shadow-[0_18px_45px_-12px_rgba(255,107,74,0.42)]',
    ringColor: '#ff7f50',
    accentHex: '#ff6b4a',
    dotClass: 'bg-[#ff6b4a]',
  },
  emerald: {
    id: 'emerald',
    label: 'Mint Emerald',
    cardGradient: 'from-[#10b981] via-[#14b8a6] to-[#0ea5e9]',
    softBg: 'from-[#10b981]/20 via-[#14b8a6]/10 to-[#171f33]',
    pillBg: 'bg-[#10b981]/20 text-[#6ee7b7] border-[#10b981]/40',
    glow: 'shadow-[0_18px_45px_-12px_rgba(16,185,129,0.40)]',
    hoverGlow: 'hover:shadow-[0_18px_45px_-12px_rgba(16,185,129,0.40)]',
    ringColor: '#34d399',
    accentHex: '#10b981',
    dotClass: 'bg-[#10b981]',
  },
  violet: {
    id: 'violet',
    label: 'Neon Violet',
    cardGradient: 'from-[#7c3aed] via-[#8b5cf6] to-[#ec4899]',
    softBg: 'from-[#8b5cf6]/20 via-[#ec4899]/10 to-[#171f33]',
    pillBg: 'bg-[#8b5cf6]/20 text-[#d8b4fe] border-[#8b5cf6]/40',
    glow: 'shadow-[0_18px_45px_-12px_rgba(139,92,246,0.45)]',
    hoverGlow: 'hover:shadow-[0_18px_45px_-12px_rgba(139,92,246,0.45)]',
    ringColor: '#a78bfa',
    accentHex: '#8b5cf6',
    dotClass: 'bg-[#8b5cf6]',
  },
  amber: {
    id: 'amber',
    label: 'Solar Amber',
    cardGradient: 'from-[#f59e0b] via-[#f97316] to-[#ef4444]',
    softBg: 'from-[#f59e0b]/20 via-[#f97316]/10 to-[#171f33]',
    pillBg: 'bg-[#f59e0b]/20 text-[#fcd34d] border-[#f59e0b]/40',
    glow: 'shadow-[0_18px_45px_-12px_rgba(245,158,11,0.40)]',
    hoverGlow: 'hover:shadow-[0_18px_45px_-12px_rgba(245,158,11,0.40)]',
    ringColor: '#fbbf24',
    accentHex: '#f59e0b',
    dotClass: 'bg-[#f59e0b]',
  },
  rose: {
    id: 'rose',
    label: 'Berry Rose',
    cardGradient: 'from-[#e11d48] via-[#f43f5e] to-[#a855f7]',
    softBg: 'from-[#f43f5e]/20 via-[#a855f7]/10 to-[#171f33]',
    pillBg: 'bg-[#f43f5e]/20 text-[#fda4af] border-[#f43f5e]/40',
    glow: 'shadow-[0_18px_45px_-12px_rgba(244,63,94,0.42)]',
    hoverGlow: 'hover:shadow-[0_18px_45px_-12px_rgba(244,63,94,0.42)]',
    ringColor: '#fb7185',
    accentHex: '#f43f5e',
    dotClass: 'bg-[#f43f5e]',
  },
};

export function getDeckTheme(key) {
  return DECK_THEMES[key] || DECK_THEMES.cobalt;
}

export const SUBJECT_SUGGESTIONS = [
  'DSA',
  'DBMS',
  'Java',
  'OS',
  'Computer Networks',
  'System Design',
  'Algorithms',
  'Mathematics',
  'General',
];
