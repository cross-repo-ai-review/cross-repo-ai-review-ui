import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components } from '../../api/schema';
import type { AddOutcome } from './use-repos';

export type DeletionPreview = components['schemas']['DeletionPreview'];

/** What deleting a repo affects, read when the confirmation opens. */
export function useDeletionPreview(repoId: string) {
  return useQuery({
    queryKey: ['deletion-preview', repoId],
    retry: false,
    gcTime: 0,
    queryFn: async (): Promise<DeletionPreview> => {
      const { data, error } = await api.GET('/api/v1/repos/{repoId}/deletion-preview', {
        params: { path: { repoId } },
      });
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

type Step = 'delete' | 'restore' | 'purge';

/**
 * Deletes a repo, brings a deleted one back, or removes it for good. The repo leaves or enters
 * every list, so everything the screens hold is read again afterwards.
 */
export function useRepoLifecycle() {
  const queryClient = useQueryClient();
  return async (step: Step, repoId: string): Promise<AddOutcome> => {
    const path = { repoId };
    const result =
      step === 'delete'
        ? await api.DELETE('/api/v1/repos/{repoId}', { params: { path }, body: {} })
        : step === 'restore'
          ? await api.POST('/api/v1/repos/{repoId}/restore', { params: { path }, body: {} })
          : await api.POST('/api/v1/repos/{repoId}/purge', { params: { path }, body: {} });
    if (result.error !== undefined) return { ok: false, ...hubError(result.error) };
    await queryClient.invalidateQueries();
    return { ok: true };
  };
}
