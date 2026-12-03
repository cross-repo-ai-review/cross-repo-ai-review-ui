import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components } from '../../api/schema';

export type EmailSettings = components['schemas']['EmailSettings'];
export type SaveEmailSettings = components['schemas']['SaveEmailSettingsRequest'];

export type Saved =
  { ok: true; settings: EmailSettings } | { ok: false; code: string; message: string };

export const KEY = ['email-settings'] as const;

/** The saved settings, or `null` when none are saved yet (the hub answers 404 for that). */
export function useEmailSettings() {
  return useQuery({
    queryKey: KEY,
    retry: false,
    queryFn: async (): Promise<EmailSettings | null> => {
      const { data, error, response } = await api.GET('/api/v1/settings/email');
      if (response.status === 404) return null;
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

export function useSaveEmailSettings() {
  const queryClient = useQueryClient();
  return async (body: SaveEmailSettings): Promise<Saved> => {
    const { data, error } = await api.PUT('/api/v1/settings/email', { body });
    if (data === undefined) return { ok: false, ...hubError(error) };
    queryClient.setQueryData(KEY, data);
    return { ok: true, settings: data };
  };
}

export function useRemoveEmailSettings() {
  const queryClient = useQueryClient();
  return async (): Promise<{ ok: true } | { ok: false; message: string }> => {
    const { error, response } = await api.DELETE('/api/v1/settings/email', {
      params: { query: {} },
    });
    if (!response.ok && response.status !== 404)
      return { ok: false, message: hubError(error).message };
    queryClient.setQueryData(KEY, null);
    return { ok: true };
  };
}

export type TestOutcome = { ok: true } | { ok: false; message: string };

/** A server that cannot be used is an answer (`ok: false` with the reason), not an error. */
export function useTestEmail() {
  const queryClient = useQueryClient();
  return async (to: string): Promise<TestOutcome> => {
    const { data, error } = await api.POST('/api/v1/settings/email/test', { body: { to } });
    if (data === undefined) return { ok: false, message: hubError(error).message };
    // The hub keeps the result with the settings: read them again so the screens show it.
    await queryClient.invalidateQueries({ queryKey: KEY });
    if (data.ok) return { ok: true };
    return { ok: false, message: data.error?.message ?? 'The test email could not be sent.' };
  };
}
