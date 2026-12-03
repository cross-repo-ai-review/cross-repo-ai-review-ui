import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components } from '../../api/schema';

export type RecommendedPrompt = components['schemas']['RecommendedReviewPrompt'];
export type PromptBuild = NonNullable<RecommendedPrompt['build']>;
export type PromptCheck = components['schemas']['ReviewPromptCheck'];

/** The prompt the hub builds for a repo's stack, read when the modal opens and never kept. */
export function useRecommendedPrompt(repoId: string) {
  return useQuery({
    queryKey: ['recommended-prompt', repoId],
    retry: false,
    gcTime: 0,
    queryFn: async (): Promise<RecommendedPrompt> => {
      const { data, error } = await api.GET('/api/v1/repos/{repoId}/recommended-review-prompt', {
        params: { path: { repoId } },
      });
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

export type CheckOutcome = { ok: true; check: PromptCheck } | { ok: false; message: string };

/** Asks the hub to read the file at an address the way a review would. It saves nothing. */
export function useCheckPrompt() {
  return async (repoId: string, url: string): Promise<CheckOutcome> => {
    const { data, error } = await api.POST('/api/v1/repos/{repoId}/review-prompt/check', {
      params: { path: { repoId } },
      body: { url },
    });
    if (data === undefined) return { ok: false, message: hubError(error).message };
    return { ok: true, check: data };
  };
}
