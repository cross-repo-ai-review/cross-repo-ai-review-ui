import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components } from '../../api/schema';

export type NoticeChannel = components['schemas']['NoticeChannel'];
export type NoticeKind = NoticeChannel['kind'];
export type NoticeTestResult = components['schemas']['NoticeChannelTestResult'];

const key = (repoId: string) => ['repo', repoId, 'notice-channel'] as const;

/**
 * The Slack or Teams channel the owners of one repo are told on, or `null` when it has none. The
 * hub never sends the webhook address: only the service, the host it points at and the last test.
 */
export function useNoticeChannel(repoId: string) {
  return useQuery({
    queryKey: key(repoId),
    retry: false,
    queryFn: async (): Promise<NoticeChannel | null> => {
      const { data, error } = await api.GET('/api/v1/repos/{repoId}/notice-channel', {
        params: { path: { repoId } },
      });
      if (data !== undefined) return data;
      const refused = hubError(error);
      if (refused.code === 'NOTICE_CHANNEL_NOT_FOUND') return null;
      throw new Error(refused.message);
    },
  });
}

export type NoticeOutcome = { ok: true } | { ok: false; message: string };

/** Sets the repo's channel, or replaces it. What the screen holds is what the hub answered. */
export function useSetNoticeChannel(repoId: string) {
  const queryClient = useQueryClient();
  return async (input: { kind: NoticeKind; webhookUrl: string }): Promise<NoticeOutcome> => {
    const { data, error } = await api.PUT('/api/v1/repos/{repoId}/notice-channel', {
      params: { path: { repoId } },
      body: input,
    });
    if (data === undefined) return { ok: false, message: hubError(error).message };
    queryClient.setQueryData(key(repoId), data);
    return { ok: true };
  };
}

/** Removes the channel and its address, so the repo is told nothing. */
export function useRemoveNoticeChannel(repoId: string) {
  const queryClient = useQueryClient();
  return async (): Promise<NoticeOutcome> => {
    const { data, error } = await api.DELETE('/api/v1/repos/{repoId}/notice-channel', {
      params: { path: { repoId } },
    });
    if (data === undefined) return { ok: false, message: hubError(error).message };
    queryClient.setQueryData(key(repoId), null);
    return { ok: true };
  };
}

export type TestOutcome = { ok: true; result: NoticeTestResult } | { ok: false; message: string };

/** Sends an example message. A channel that fails is a result, not an error: the hub says so in it. */
export function useTestNoticeChannel(repoId: string) {
  const queryClient = useQueryClient();
  return async (): Promise<TestOutcome> => {
    const { data, error } = await api.POST('/api/v1/repos/{repoId}/notice-channel/test', {
      params: { path: { repoId } },
    });
    if (data === undefined) return { ok: false, message: hubError(error).message };
    // The channel keeps the result of its last test, so it is read again.
    await queryClient.invalidateQueries({ queryKey: key(repoId) });
    return { ok: true, result: data };
  };
}
