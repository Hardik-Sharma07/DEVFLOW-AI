'use client';

import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { FileArchive, FileText, FileVideo, ImageIcon, Loader2, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/shared/empty-state';
import { filesService } from '@/services/misc.service';
import { apiErrorMessage } from '@/lib/api';
import { formatBytes } from '@/lib/utils';

function iconFor(mimeType: string) {
  if (mimeType.startsWith('image/')) return ImageIcon;
  if (mimeType.startsWith('video/')) return FileVideo;
  if (mimeType.includes('zip')) return FileArchive;
  return FileText;
}

export function FilesPanel({ projectId, canEdit }: { projectId: string; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [uploading, setUploading] = useState(false);

  const files = useQuery({
    queryKey: ['files', projectId, page],
    queryFn: () => filesService.listForProject(projectId, page),
    placeholderData: keepPreviousData,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['files', projectId] });

  const onUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      await filesService.upload(file, { projectId });
      refresh();
      toast.success('File uploaded');
    } catch (error) {
      toast.error(apiErrorMessage(error));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      {canEdit && (
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed py-10 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:bg-primary/5">
          {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
          {uploading ? 'Uploading…' : 'Click to upload — images, PDF, ZIP, video (max 25 MB)'}
          <input
            type="file"
            className="hidden"
            accept="image/*,video/*,.pdf,.zip,.txt,.md,.json"
            onChange={(event) => onUpload(event.target.files?.[0])}
          />
        </label>
      )}

      {files.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      ) : files.data?.items.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No files yet"
          description="Files uploaded to tasks and chat also appear here."
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {files.data?.items.map((file) => {
              const Icon = iconFor(file.mimeType);
              const isImage = file.mimeType.startsWith('image/');
              const isVideo = file.mimeType.startsWith('video/');
              return (
                <div key={file.id} className="group overflow-hidden rounded-xl border bg-card">
                  <a href={file.url} target="_blank" rel="noreferrer" className="block">
                    {isImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={file.url} alt={file.name} className="h-28 w-full object-cover" />
                    ) : isVideo ? (
                      <video src={file.url} className="h-28 w-full object-cover" muted />
                    ) : (
                      <div className="flex h-28 items-center justify-center bg-muted/50">
                        <Icon className="h-8 w-8 text-muted-foreground" />
                      </div>
                    )}
                  </a>
                  <div className="flex items-center gap-2 p-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{file.name}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {formatBytes(file.size)} · {format(new Date(file.createdAt), 'MMM d')}
                        {file.uploader ? ` · ${file.uploader.name}` : ''}
                      </p>
                    </div>
                    {canEdit && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Delete file"
                        className="opacity-0 transition-opacity group-hover:opacity-100"
                        onClick={async () => {
                          try {
                            await filesService.remove(file.id);
                            refresh();
                          } catch (error) {
                            toast.error(apiErrorMessage(error));
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {(files.data?.meta.pages ?? 1) > 1 && (
            <div className="flex justify-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= (files.data?.meta.pages ?? 1)}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
