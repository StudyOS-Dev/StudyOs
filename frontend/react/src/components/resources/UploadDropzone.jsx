import React, { useRef, useState } from 'react';
import { FILE_ACCEPT_ATTR } from '../../services/resourcesService';

const STANDARD_BADGES = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.txt', '.md'];
const PRESENTATION_BADGES = ['.pptx', '.ppt', '.ppsx'];

function hasDraggedFiles(dataTransfer) {
  if (!dataTransfer?.types) return false;
  return Array.from(dataTransfer.types).includes('Files');
}

/**
 * Accessible drag-and-drop and click/keyboard upload dropzone.
 * Uses a drag-depth counter so hovering over child elements does not flicker.
 */
export default function UploadDropzone({ isUploading = false, uploadStatusText = '', fileInputRef, onFilesSelected }) {
  const [isDragActive, setIsDragActive] = useState(false);
  const dragDepthRef = useRef(0);

  const openFilePicker = () => {
    if (isUploading) return;
    fileInputRef?.current?.click();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openFilePicker();
    }
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!hasDraggedFiles(e.dataTransfer)) return;
    dragDepthRef.current += 1;
    setIsDragActive(true);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!hasDraggedFiles(e.dataTransfer)) return;
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!hasDraggedFiles(e.dataTransfer)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragActive(false);
    if (isUploading) return;
    if (!hasDraggedFiles(e.dataTransfer)) return;

    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length > 0 && onFilesSelected) {
      onFilesSelected(files);
    }
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || []);
    // Reset value so picking the exact same file again triggers onChange
    e.target.value = '';
    if (files.length > 0 && onFilesSelected) {
      onFilesSelected(files);
    }
  };

  const containerStateClasses = isDragActive
    ? 'border-[#2e5bff] bg-[#2e5bff]/12 scale-[1.005]'
    : 'border-outline-variant/40 bg-surface-container/60 hover:bg-surface-container-high/70 hover:border-primary/50';

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Upload resources dropzone. Click, press Enter, or drag and drop files."
      aria-disabled={isUploading}
      onClick={openFilePicker}
      onKeyDown={handleKeyDown}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`border-2 border-dashed rounded-xl p-6 sm:p-8 text-center transition-all cursor-pointer select-none group focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 ${containerStateClasses} ${
        isUploading ? 'opacity-80 cursor-wait' : ''
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={FILE_ACCEPT_ATTR}
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="w-12 h-12 rounded-2xl bg-primary-container/15 border border-primary-container/30 text-primary flex items-center justify-center mx-auto mb-3 group-hover:scale-105 transition-transform">
        <span className="material-symbols-outlined text-[28px]">
          {isUploading ? 'sync' : 'upload_file'}
        </span>
      </div>

      <p className="text-sm font-semibold text-on-surface mb-1">
        {isUploading
          ? uploadStatusText || 'Uploading files...'
          : 'Drag and drop files here, or click to browse'}
      </p>

      <p className="text-xs text-on-surface-variant flex flex-wrap items-center justify-center gap-1.5 mt-1.5">
        <span>Supported:</span>
        {STANDARD_BADGES.map((ext) => (
          <span
            key={ext}
            className="px-1.5 py-0.5 rounded bg-surface-container-highest text-on-surface font-mono text-[11px]"
          >
            {ext}
          </span>
        ))}
        {PRESENTATION_BADGES.map((ext) => (
          <span
            key={ext}
            className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-mono text-[11px]"
          >
            {ext}
          </span>
        ))}
        <span className="text-on-surface-variant/70 ml-1">• up to 25 MB</span>
      </p>
    </div>
  );
}
