import React from 'react';

/**
 * Search, file-type filter, and sort controls for Folder Resources.
 * Uses explicit form-select class because @tailwindcss/forms uses strategy: 'class'.
 */
export default function ResourcesToolbar({
  searchQuery,
  onSearchChange,
  filterType,
  onFilterChange,
  sortBy,
  onSortChange,
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="relative flex-1 max-w-md">
        <span className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
          search
        </span>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search resources in this folder..."
          aria-label="Search resources in this folder"
          className="w-full h-10 pl-9 pr-4 bg-surface-container border border-outline-variant/30 rounded-lg text-sm text-on-surface placeholder-on-surface-variant/60 focus:outline-none focus:border-primary/70 transition-colors"
        />
      </div>

      <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
        <select
          value={filterType}
          onChange={(e) => onFilterChange(e.target.value)}
          aria-label="Filter resources by file type"
          className="form-select h-10 px-3 pr-8 bg-surface-container border border-outline-variant/30 rounded-lg text-xs font-medium text-on-surface focus:outline-none focus:border-primary/70"
        >
          <option value="all">All File Types</option>
          <option value="pdf">PDF Documents</option>
          <option value="presentation">Presentations (PPT, PPTX, PPSX)</option>
          <option value="image">Images (PNG, JPG, WEBP)</option>
          <option value="text">Notes &amp; Text (TXT, MD)</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => onSortChange(e.target.value)}
          aria-label="Sort resources"
          className="form-select h-10 px-3 pr-8 bg-surface-container border border-outline-variant/30 rounded-lg text-xs font-medium text-on-surface focus:outline-none focus:border-primary/70"
        >
          <option value="recent">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="name">Name (A – Z)</option>
          <option value="size">Size (Largest First)</option>
        </select>
      </div>
    </div>
  );
}
