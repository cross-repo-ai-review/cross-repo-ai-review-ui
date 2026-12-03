import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components } from '../../api/schema';

export type GitHubApp = components['schemas']['GitHubAppSettings'];
export type SaveGitHubApp = components['schemas']['SaveGitHubAppRequest'];
export type TestResult = components['schemas']['TestGitHubAppResult'];

export type Saved = { ok: true } | { ok: false; code: string; message: string };

const KEY = ['github-app'] as const;

/** The saved App, or `null` when none is saved yet (the hub answers 404 for that). */
export function useGitHubApp() {
  return useQuery({
    queryKey: KEY,
    retry: false,
    queryFn: async (): Promise<GitHubApp | null> => {
      const { data, error, response } = await api.GET('/api/v1/settings/github-app');
      if (response.status === 404) return null;
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

export function useSaveGitHubApp() {
  const queryClient = useQueryClient();
  return async (body: SaveGitHubApp): Promise<Saved> => {
    const { data, error } = await api.PUT('/api/v1/settings/github-app', { body });
    if (data === undefined) return { ok: false, ...hubError(error) };
    queryClient.setQueryData(KEY, data);
    return { ok: true };
  };
}

export function useRemoveGitHubApp() {
  const queryClient = useQueryClient();
  return async (): Promise<Saved> => {
    const { error, response } = await api.DELETE('/api/v1/settings/github-app', {
      params: { query: {} },
    });
    if (!response.ok && response.status !== 404) return { ok: false, ...hubError(error) };
    queryClient.setQueryData(KEY, null);
    return { ok: true };
  };
}

export type TestOutcome =
  { ok: true; result: TestResult } | { ok: false; code: string; message: string };

/**
 * GitHub refusing the App, or not being reachable, is an answer (`ok: false` with what to check),
 * not an error; so is the hub saying no App is saved.
 */
export function useTestGitHubApp() {
  return async (gitUrl: string | undefined): Promise<TestOutcome> => {
    const { data, error } = await api.POST('/api/v1/settings/github-app/test', {
      body: gitUrl === undefined ? {} : { gitUrl },
    });
    if (data === undefined) return { ok: false, ...hubError(error) };
    if (data.ok) return { ok: true, result: data };
    return {
      ok: false,
      code: data.error?.code ?? 'UNKNOWN',
      message: data.error?.message ?? 'The connection could not be tested.',
    };
  };
}
