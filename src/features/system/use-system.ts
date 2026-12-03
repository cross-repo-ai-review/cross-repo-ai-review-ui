import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components } from '../../api/schema';

export type SystemStatus = components['schemas']['SystemStatus'];
export type Component = SystemStatus['components'][number];
export type ComponentId = Component['id'];
export type PollReport = components['schemas']['PollReport'];

export const STATUS_KEY = ['system-status'] as const;

/** The state of every moving part, read again every few seconds so a part that went down is seen. */
export function useSystemStatus(options: { enabled?: boolean; intervalMs?: number } = {}) {
  return useQuery({
    queryKey: STATUS_KEY,
    enabled: options.enabled ?? true,
    retry: false,
    staleTime: 0,
    refetchInterval: options.intervalMs ?? 15_000,
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<SystemStatus> => {
      const { data, error } = await api.GET('/api/v1/system/status');
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

export type PollOutcome =
  { ok: true; report: PollReport } | { ok: false; code: string; message: string };

/** Runs change detection once, now. The status is read again after, because the queue changed. */
export function usePollNow() {
  const queryClient = useQueryClient();
  return async (): Promise<PollOutcome> => {
    const { data, error } = await api.POST('/api/v1/system/poll', { body: {} });
    if (data === undefined) return { ok: false, ...hubError(error) };
    await queryClient.invalidateQueries({ queryKey: STATUS_KEY });
    return { ok: true, report: data };
  };
}

/** What a part's state means, in words (never colour alone). */
/** What a part's state is called. A setting that waits for a restart is not "late". */
export const statusLabel = (part: Pick<Component, 'id' | 'status'>): string =>
  part.id === 'settings' && part.status === 'degraded'
    ? 'Restart needed'
    : statusWords[part.status];

export const statusWords: Record<Component['status'], string> = {
  up: 'Running',
  degraded: 'Late or slow',
  down: 'Down',
  'not-configured': 'Not set up',
  off: 'Off',
};
