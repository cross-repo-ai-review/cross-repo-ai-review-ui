import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components } from '../../api/schema';

export type RepoConfig = components['schemas']['RepoConfig'];
export type RepoSetting = RepoConfig['settings'][number];
export type RepoSettingValue = RepoSetting['value'];
/** What an override can hold: text, a list of words, or a whole number (the wait for a verdict). */
export type OverrideValue = string | number | string[];

const key = (repoId: string) => ['repo', repoId, 'config'] as const;

/** The review settings of one repo, each with its value and where the value comes from. */
export function useRepoConfig(repoId: string) {
  return useQuery({
    queryKey: key(repoId),
    retry: false,
    queryFn: async (): Promise<RepoConfig> => {
      const { data, error } = await api.GET('/api/v1/repos/{repoId}/config', {
        params: { path: { repoId } },
      });
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

export type ChangeOutcome = { ok: true } | { ok: false; message: string };

/**
 * Sets the admin's override of some settings for the repo, `null` removes one. The screen shows
 * what the hub answers, so it never shows a value the hub did not accept.
 */
export function useChangeRepoConfig(repoId: string) {
  const queryClient = useQueryClient();
  return async (changes: Record<string, OverrideValue | null>): Promise<ChangeOutcome> => {
    const { data, error } = await api.PATCH('/api/v1/repos/{repoId}/config', {
      params: { path: { repoId } },
      body: { changes },
    });
    if (data === undefined) return { ok: false, message: hubError(error).message };
    queryClient.setQueryData(key(repoId), data);
    return { ok: true };
  };
}
