import React from 'react';

/**
 * Empty state for Folder Resources when either the folder has no uploads yet
 * or the active search/filter yields zero matches.
 */
export default function ResourcesEmptyState({
  hasResources = false,
  searchQuery = '',
  onUploadClick,
  onClearFilters,
}) {
  const trimmedQuery = searchQuery.trim();

  if (hasResources) {
    return (
      <div className="bg-surface-container/60 border border-outline-variant/25 rounded-xl p-10 text-center flex flex-col items-center">
        <div className="w-16 h-16 rounded-2xl bg-surface-container-high border border-outline-variant/25 flex items-center justify-center text-on-surface-variant mb-4">
          <span className="material-symbols-outlined text-[32px]">search_off</span>
        </div>
        <h3 className="text-lg font-display font-bold text-on-surface mb-1">
          No matching resources
        </h3>
        <p className="text-sm text-on-surface-variant max-w-md mb-6">
          {trimmedQuery
            ? `No files found matching "${trimmedQuery}". Try refining your search or filter.`
            : 'No files match the selected file type filter. Try clearing your filter.'}
        </p>
        {onClearFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="px-4 py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface border border-outline-variant/30 text-sm font-semibold transition-all flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">filter_alt_off</span>
            <span>Clear Search &amp; Filter</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="bg-surface-container/60 border border-outline-variant/25 rounded-xl p-10 text-center flex flex-col items-center">
      <div className="w-16 h-16 rounded-2xl bg-surface-container-high border border-outline-variant/25 flex items-center justify-center text-on-surface-variant mb-4">
        <span className="material-symbols-outlined text-[32px]">folder_open</span>
      </div>
      <h3 className="text-lg font-display font-bold text-on-surface mb-1">No resources yet</h3>
      <p className="text-sm text-on-surface-variant max-w-md mb-6">
        Upload PDFs, diagrams, lecture slides, or study guides to keep all your materials organized
        in one place.
      </p>
      <button
        type="button"
        onClick={onUploadClick}
        className="px-4 py-2 rounded-lg bg-primary-container hover:bg-[#1e46e0] text-white text-sm font-semibold transition-all flex items-center gap-2"
      >
        <span className="material-symbols-outlined text-[18px]">add</span>
        <span>Upload First Resource</span>
      </button>
    </div>
  );
}
