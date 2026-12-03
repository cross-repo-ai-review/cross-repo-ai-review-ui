import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components, paths } from '../../api/schema';

export type Provider = components['schemas']['Provider'];
export type ProviderType = Provider['type'];
export type NewProvider = components['schemas']['CreateProviderRequest'];
export type Roles = components['schemas']['ProviderRoles'];
export type RoleName = keyof Roles;
export type ConnectionReport = components['schemas']['ConnectionReport'];
type ProvidersPage = components['schemas']['ProvidersPage'];
export type ProviderSort = NonNullable<
  NonNullable<paths['/api/v1/providers']['get']['parameters']['query']>['sort']
>;

export const PROVIDERS_KEY = ['providers'] as const;
const ROLES_KEY = ['provider-roles'] as const;

export interface ProvidersParams {
  limit: number;
  sort: ProviderSort;
  order: 'asc' | 'desc';
  q?: string;
  cursor?: string;
}

export type Outcome = { ok: true } | { ok: false; code: string; message: string };

/** One page of the providers, searched, sorted and cut by the hub. */
export function useProviders(params: ProvidersParams) {
  return useQuery({
    queryKey: [...PROVIDERS_KEY, params],
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<ProvidersPage> => {
      const { data, error } = await api.GET('/api/v1/providers', { params: { query: params } });
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

/** Every provider by name, for the menus that choose one (the hub caps a page at 200). */
export function useProviderOptions() {
  return useProviders({ limit: 200, sort: 'name', order: 'asc' });
}

/** Which provider serves each role. */
export function useRoles() {
  return useQuery({
    queryKey: ROLES_KEY,
    retry: false,
    queryFn: async (): Promise<Roles> => {
      const { data, error } = await api.GET('/api/v1/provider-roles');
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

/** Every change reads the providers (and the roles, which depend on them) again. */
export function useProviderActions() {
  const queryClient = useQueryClient();
  const done = async (): Promise<Outcome> => {
    await queryClient.invalidateQueries({ queryKey: PROVIDERS_KEY });
    await queryClient.invalidateQueries({ queryKey: ROLES_KEY });
    return { ok: true };
  };
  return {
    add: async (body: NewProvider): Promise<Outcome> => {
      const { error } = await api.POST('/api/v1/providers', { body });
      return error === undefined ? done() : { ok: false, ...hubError(error) };
    },
    setEnabled: async (name: string, enabled: boolean): Promise<Outcome> => {
      const { error } = await api.PATCH('/api/v1/providers/{name}', {
        params: { path: { name } },
        body: { enabled },
      });
      return error === undefined ? done() : { ok: false, ...hubError(error) };
    },
    remove: async (name: string): Promise<Outcome> => {
      const { error } = await api.DELETE('/api/v1/providers/{name}', {
        params: { path: { name }, query: {} },
      });
      return error === undefined ? done() : { ok: false, ...hubError(error) };
    },
    setRoles: async (roles: Roles): Promise<Outcome> => {
      const { error } = await api.PUT('/api/v1/provider-roles', { body: roles });
      return error === undefined ? done() : { ok: false, ...hubError(error) };
    },
  };
}

export type TestOutcome =
  { ok: true; report: ConnectionReport } | { ok: false; code: string; message: string };

/**
 * A provider that fails its checks is an answer (`ok: false` in the report), not an error. The
 * call itself fails only when the hub cannot run it.
 */
export function useTestProvider() {
  return async (name: string): Promise<TestOutcome> => {
    const { data, error } = await api.POST('/api/v1/providers/{name}/test', {
      params: { path: { name } },
    });
    return data === undefined ? { ok: false, ...hubError(error) } : { ok: true, report: data };
  };
}

export const typeWords: Record<ProviderType, string> = {
  'openai-compatible': 'OpenAI-compatible',
  anthropic: 'Anthropic',
  'agent-cli': 'Agent CLI',
};

export const roleDetails: { role: RoleName; label: string; purpose: string }[] = [
  {
    role: 'reasoning',
    label: 'Reasoning',
    purpose: 'Plans the review, analyses the impact, writes fixes and verifies them.',
  },
  { role: 'summary', label: 'Summary', purpose: 'Writes the summary comment on the pull request.' },
  {
    role: 'extraction',
    label: 'Extraction',
    purpose: 'Settles ambiguous usages found while scanning.',
  },
  {
    role: 'fallback',
    label: 'Fallback',
    purpose: 'Used when the role’s own provider may not be given a repo’s code.',
  },
];
