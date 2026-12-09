/**
 * StudyOS - Shared Top-Right Header User Profile Component (Non-React Pages)
 *
 * Matches the React HeaderUserProfile component across dashboard.html,
 * library.html, folder.html, folder-notes.html, and folder-resources.html.
 * Displays user avatar/initials, @username, email, and account dropdown.
 */
(function (window) {
  'use strict';

  function escapeHTML(str) {
    if (!str || typeof str !== 'string') return '';
    return str.replace(/[&<>'"]/g, (tag) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;',
    }[tag] || tag));
  }

  function getInitials(name, username) {
    const source = (name || username || 'U').trim();
    if (!source) return 'U';
    const parts = source.split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return source.slice(0, 2).toUpperCase();
  }

  function getStoredUser() {
    try {
      return JSON.parse(localStorage.getItem('currentUser'));
    } catch {
      return null;
    }
  }

  function renderProfile(userOverride) {
    const containers = document.querySelectorAll('#header-user-profile');
    if (!containers.length) return;

    const user = userOverride || getStoredUser();
    if (!user) return;

    const displayName = user.name || user.username || 'Student';
    const usernameText = user.username ? `@${user.username}` : displayName;
    const emailText = user.email || '';
    const initials = getInitials(user.name, user.username);
    const avatarHtml = user.avatar
      ? `<img src="${escapeHTML(user.avatar)}" alt="${escapeHTML(displayName)}" class="w-8 h-8 rounded-full object-cover border border-primary/40 shrink-0">`
      : `<div class="w-8 h-8 rounded-full bg-primary-container/25 border border-primary/40 flex items-center justify-center text-xs font-bold text-primary shrink-0">${escapeHTML(initials)}</div>`;

    const dropdownAvatarHtml = user.avatar
      ? `<img src="${escapeHTML(user.avatar)}" alt="${escapeHTML(displayName)}" class="w-9 h-9 rounded-full object-cover border border-primary/40 shrink-0">`
      : `<div class="w-9 h-9 rounded-full bg-primary-container/25 border border-primary/40 flex items-center justify-center text-xs font-bold text-primary shrink-0">${escapeHTML(initials)}</div>`;

    containers.forEach((container) => {
      const compact = container.dataset.compact === 'true';

      container.className = 'relative';
      container.innerHTML = `
        <button type="button" class="studyos-profile-trigger flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-full bg-surface-container/90 hover:bg-surface-container-high border border-outline-variant/45 hover:border-primary/45 transition-all cursor-pointer max-w-[260px]" aria-expanded="false" aria-haspopup="menu">
          ${avatarHtml}
          ${compact ? '' : `
            <div class="hidden sm:flex flex-col items-start min-w-0 text-left leading-tight">
              <span class="text-xs font-semibold text-on-surface truncate max-w-[140px]">${escapeHTML(usernameText)}</span>
              ${emailText ? `<span class="text-[10px] text-outline truncate max-w-[150px]">${escapeHTML(emailText)}</span>` : ''}
            </div>
          `}
          <span class="material-symbols-outlined text-[16px] text-outline transition-transform studyos-profile-chevron">expand_more</span>
        </button>

        <div role="menu" class="studyos-profile-menu hidden absolute right-0 mt-2 w-64 rounded-2xl bg-surface-container/95 backdrop-blur-xl border border-outline-variant/50 shadow-2xl py-2 z-50 text-xs">
          <div class="px-4 py-2.5 border-b border-outline-variant/30 flex items-center gap-3">
            ${dropdownAvatarHtml}
            <div class="min-w-0 flex-1">
              <p class="font-semibold text-on-surface truncate">${escapeHTML(displayName)}</p>
              <p class="text-[11px] text-primary truncate">${escapeHTML(usernameText)}</p>
              ${emailText ? `<p class="text-[11px] text-outline truncate">${escapeHTML(emailText)}</p>` : ''}
            </div>
          </div>

          <div class="py-1">
            <a href="dashboard.html" role="menuitem" class="flex items-center gap-2.5 px-4 py-2 text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/60 transition-colors">
              <span class="material-symbols-outlined text-[16px] text-primary">dashboard</span>
              <span>Dashboard</span>
            </a>
            <a href="library.html" role="menuitem" class="flex items-center gap-2.5 px-4 py-2 text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/60 transition-colors">
              <span class="material-symbols-outlined text-[16px] text-primary">library_books</span>
              <span>Library</span>
            </a>
            <a href="flashcards.html" role="menuitem" class="flex items-center gap-2.5 px-4 py-2 text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/60 transition-colors">
              <span class="material-symbols-outlined text-[16px] text-primary">style</span>
              <span>Flashcards</span>
            </a>
            <a href="notes.html" role="menuitem" class="flex items-center gap-2.5 px-4 py-2 text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/60 transition-colors">
              <span class="material-symbols-outlined text-[16px] text-primary">description</span>
              <span>Smart Notes</span>
            </a>
          </div>

          <div class="pt-1 border-t border-outline-variant/30">
            <button type="button" role="menuitem" class="studyos-profile-logout w-full flex items-center gap-2.5 px-4 py-2 text-error hover:bg-error-container/25 transition-colors cursor-pointer text-left">
              <span class="material-symbols-outlined text-[16px]">logout</span>
              <span>Logout</span>
            </button>
          </div>
        </div>
      `;

      const trigger = container.querySelector('.studyos-profile-trigger');
      const menu = container.querySelector('.studyos-profile-menu');
      const chevron = container.querySelector('.studyos-profile-chevron');
      const logoutBtn = container.querySelector('.studyos-profile-logout');

      if (trigger && menu) {
        trigger.addEventListener('click', (e) => {
          e.stopPropagation();
          const isHidden = menu.classList.contains('hidden');
          menu.classList.toggle('hidden', !isHidden);
          trigger.setAttribute('aria-expanded', String(isHidden));
          if (chevron) chevron.classList.toggle('rotate-180', isHidden);
        });
      }

      if (logoutBtn) {
        logoutBtn.addEventListener('click', (e) => {
          if (window.StudyOSAuth && typeof window.StudyOSAuth.handleLogout === 'function') {
            window.StudyOSAuth.handleLogout(e);
          }
        });
      }
    });
  }

  document.addEventListener('click', (e) => {
    document.querySelectorAll('#header-user-profile').forEach((container) => {
      if (!container.contains(e.target)) {
        const menu = container.querySelector('.studyos-profile-menu');
        const trigger = container.querySelector('.studyos-profile-trigger');
        const chevron = container.querySelector('.studyos-profile-chevron');
        if (menu) menu.classList.add('hidden');
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
        if (chevron) chevron.classList.remove('rotate-180');
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('#header-user-profile .studyos-profile-menu').forEach((m) => {
        m.classList.add('hidden');
      });
    }
  });

  document.addEventListener('DOMContentLoaded', () => renderProfile());
  window.addEventListener('studyos:authenticated', (e) => renderProfile(e.detail));

  window.StudyOSHeaderProfile = {
    render: renderProfile,
  };
})(window);
