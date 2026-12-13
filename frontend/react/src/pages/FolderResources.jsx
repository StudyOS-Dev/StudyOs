import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import FolderWorkspaceShell from '../components/layout/FolderWorkspaceShell';
import ConfirmDialog from '../components/common/ConfirmDialog';
import UploadDropzone from '../components/resources/UploadDropzone';
import ResourcesToolbar from '../components/resources/ResourcesToolbar';
import ResourceCard from '../components/resources/ResourceCard';
import ResourcesEmptyState from '../components/resources/ResourcesEmptyState';
import ResourcePreviewModal from '../components/resources/ResourcePreviewModal';
import { useToast } from '../context/ToastContext';
import { useThumbnailBlobCache } from '../hooks/useObjectUrl';
import { useResourceExtractions } from '../hooks/useResourceExtractions';
import {
  deleteResource,
  formatFileSize,
  getFileCategory,
  listResources,
  uploadResource,
  validateFile,
} from '../services/resourcesService';

/**
 * Folder Resources page (/folder-resources) ported from legacy folder-resources.html/js.
 * Preserves sequential multi-file upload, search/filter/sort, extraction polling,
 * thumbnail lazy loading + objectURL cleanup, and in-page preview modal.
 */
export default function FolderResources() {
  const [searchParams] = useSearchParams();
  const folderId = searchParams.get('id');
  const toast = useToast();

  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(Boolean(folderId));
  const [loadError, setLoadError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [sortBy, setSortBy] = useState('recent');

  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState('');

  const [previewResource, setPreviewResource] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fileInputRef = useRef(null);
  const mountedRef = useRef(true);

  const { getThumbnailBlob, evictThumbnail } = useThumbnailBlobCache(folderId);
  const {
    extractionMap,
    isStalled,
    retryingIds,
    refreshExtractions,
    retryExtraction,
  } = useResourceExtractions(folderId, resources);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadFolderResources = useCallback(
    async ({ signal, resetPolls = false } = {}) => {
      if (!folderId) {
        setResources([]);
        setLoading(false);
        setLoadError('');
        return;
      }

      setLoading(true);
      setLoadError('');
      try {
        const list = await listResources(folderId, { signal });
        if (!mountedRef.current || signal?.aborted) return;
        setResources(list);
        setLoading(false);
        await refreshExtractions({ resetPolls });
      } catch (err) {
        if (err?.name === 'AbortError' || !mountedRef.current) return;
        setLoading(false);
        setLoadError(err?.message || 'Unable to load resources for this folder.');
      }
    },
    [folderId, refreshExtractions]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadFolderResources({ signal: controller.signal, resetPolls: true });
    return () => controller.abort();
  }, [loadFolderResources]);

  const handleFilesSelected = useCallback(
    async (files) => {
      if (!folderId || !files || files.length === 0 || isUploading) return;

      setIsUploading(true);
      let successCount = 0;
      let errorCount = 0;

      for (let i = 0; i < files.length; i += 1) {
        if (!mountedRef.current) break;
        const file = files[i];
        setUploadStatusText(
          files.length > 1
            ? `Uploading ${i + 1} of ${files.length}: ${file.name}...`
            : `Uploading ${file.name}...`
        );

        const validation = validateFile(file);
        if (!validation.valid) {
          toast.error(validation.error, { duration: 4500 });
          errorCount += 1;
          continue;
        }

        try {
          await uploadResource(folderId, file);
          successCount += 1;
        } catch (err) {
          errorCount += 1;
          toast.error(
            `Failed to upload "${file.name}": ${err?.message || 'Upload failed.'}`,
            { duration: 5000 }
          );
        }
      }

      if (!mountedRef.current) return;
      setIsUploading(false);
      setUploadStatusText('');

      if (successCount > 0) {
        toast.success(
          `Successfully uploaded ${successCount} resource${successCount > 1 ? 's' : ''}!`
        );
        await loadFolderResources({ resetPolls: true });
      } else if (errorCount === 0) {
        // No-op safeguard
      }
    },
    [folderId, isUploading, toast, loadFolderResources]
  );

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    const id = deleteTarget._id || deleteTarget.id;
    setIsDeleting(true);

    try {
      await deleteResource(id);
      if (!mountedRef.current) return;

      evictThumbnail(id);
      if (previewResource && (previewResource._id || previewResource.id) === id) {
        setPreviewResource(null);
      }
      setDeleteTarget(null);
      toast.info('Resource deleted successfully.');
      await loadFolderResources();
    } catch (err) {
      if (!mountedRef.current) return;
      toast.error(`Failed to delete resource: ${err?.message || 'Unable to delete.'}`);
    } finally {
      if (mountedRef.current) {
        setIsDeleting(false);
      }
    }
  };

  const handleRetryExtraction = async (resourceId) => {
    try {
      await retryExtraction(resourceId);
    } catch (err) {
      toast.error(err?.message || 'Retry failed.');
    }
  };

  const totalBytes = useMemo(
    () => resources.reduce((sum, item) => sum + (Number(item?.size) || 0), 0),
    [resources]
  );

  const filteredResources = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = resources.filter((res) => {
      const name = String(res?.name || '').toLowerCase();
      const matchesSearch = !query || name.includes(query);
      if (!matchesSearch) return false;

      if (filterType === 'all') return true;
      const category = getFileCategory(res);
      if (filterType === 'text') {
        return category === 'text' || category === 'markdown';
      }
      return category === filterType;
    });

    const sorted = [...filtered];
    if (sortBy === 'recent') {
      sorted.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    } else if (sortBy === 'oldest') {
      sorted.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
    } else if (sortBy === 'name') {
      sorted.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    } else if (sortBy === 'size') {
      sorted.sort((a, b) => (Number(b.size) || 0) - (Number(a.size) || 0));
    }
    return sorted;
  }, [resources, searchQuery, filterType, sortBy]);

  const countBadgeText = loading
    ? 'Loading...'
    : `${resources.length} File${resources.length !== 1 ? 's' : ''} (${formatFileSize(totalBytes)})`;

  return (
    <FolderWorkspaceShell folderId={folderId} activeTab="resources">
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Page Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-display font-bold text-on-surface">
                  Folder Resources
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-surface-container-high border border-outline-variant/30 text-on-surface-variant">
                  {countBadgeText}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-primary-container/15 text-primary border border-primary-container/30">
                  Max 25 MB / file
                </span>
              </div>
              <p className="text-sm text-on-surface-variant mt-1">
                Store and organize PDFs, lecture slides, reference images, and markdown notes for
                this folder.
              </p>
            </div>

            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="h-10 px-4 rounded-lg bg-primary-container hover:bg-[#1e46e0] text-white text-sm font-semibold transition-all shadow-[0_0_20px_-5px_rgba(46,91,255,0.5)] hover:shadow-[0_0_24px_-3px_rgba(46,91,255,0.65)] flex items-center justify-center gap-2 shrink-0 disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[18px]">cloud_upload</span>
              <span>{isUploading ? 'Uploading...' : 'Upload Files'}</span>
            </button>
          </div>

          {/* Inline Error Banner */}
          {loadError && (
            <div
              role="alert"
              className="rounded-xl bg-error-container/20 border border-error/30 px-4 py-3 text-sm text-error flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
                <span className="truncate">{loadError}</span>
              </div>
              <button
                type="button"
                onClick={() => setLoadError('')}
                className="text-xs font-semibold hover:underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Drag-and-Drop Zone */}
          <UploadDropzone
            isUploading={isUploading}
            uploadStatusText={uploadStatusText}
            fileInputRef={fileInputRef}
            onFilesSelected={handleFilesSelected}
          />

          {/* Search, Type Filter & Sort */}
          <ResourcesToolbar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            filterType={filterType}
            onFilterChange={setFilterType}
            sortBy={sortBy}
            onSortChange={setSortBy}
          />

          {/* Resources Content Area */}
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-center">
              <span className="material-symbols-outlined text-[36px] text-primary animate-spin">
                progress_activity
              </span>
              <p className="text-sm text-on-surface-variant">Loading folder resources...</p>
            </div>
          ) : filteredResources.length === 0 ? (
            <ResourcesEmptyState
              hasResources={resources.length > 0}
              searchQuery={searchQuery}
              onUploadClick={() => fileInputRef.current?.click()}
              onClearFilters={() => {
                setSearchQuery('');
                setFilterType('all');
              }}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 pb-8">
              {filteredResources.map((resource) => {
                const id = String(resource._id || resource.id);
                return (
                  <ResourceCard
                    key={id}
                    resource={resource}
                    extraction={extractionMap[id] || null}
                    isStalled={isStalled}
                    isRetrying={retryingIds.has(id)}
                    onRetryExtraction={handleRetryExtraction}
                    onPreview={setPreviewResource}
                    onDelete={setDeleteTarget}
                    getThumbnailBlob={getThumbnailBlob}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Preview Modal */}
      <ResourcePreviewModal
        open={Boolean(previewResource)}
        resource={previewResource}
        onClose={() => setPreviewResource(null)}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Resource?"
        message={`Are you sure you want to delete "${
          deleteTarget?.name || 'Untitled Resource'
        }"? This action permanently removes the stored file from this folder.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        destructive
        busy={isDeleting}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          if (!isDeleting) setDeleteTarget(null);
        }}
      />
    </FolderWorkspaceShell>
  );
}
