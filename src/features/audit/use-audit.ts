import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components, paths } from '../../api/schema';

export type AuditEntry = components['schemas']['AuditEntry'];
export type AuditOutcome = AuditEntry['outcome'];
type AuditPage = components['schemas']['AuditPage'];
export type AuditSort = NonNullable<
  NonNullable<paths['/api/v1/audit']['get']['parameters']['query']>['sort']
>;

export const AUDIT_KEY = ['audit'] as const;

export interface AuditParams {
  limit: number;
  sort: AuditSort;
  order: 'asc' | 'desc';
  q?: string;
  cursor?: string;
}

/** One page of the audit log, searched, sorted and cut by the hub. */
export function useAudit(params: AuditParams) {
  return useQuery({
    queryKey: [...AUDIT_KEY, params],
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<AuditPage> => {
      const { data, error } = await api.GET('/api/v1/audit', { params: { query: params } });
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

/** What happened to the action, in words (never colour alone). */
export function outcomeWords(outcome: AuditOutcome): string {
  switch (outcome) {
    case 'succeeded':
      return 'Succeeded';
    case 'failed':
      return 'Failed';
    case 'started':
      return 'Started, not finished';
  }
}
