import { useEmailSettings } from './use-email-settings';

/**
 * Whether the hub can email people yet: email must be set up and its last test email must have
 * passed. Adding a person emails them a temporary password, so the People screen waits for this.
 */
export type EmailReadiness =
  | { state: 'checking' }
  | { state: 'unknown'; message: string; retry: () => void; busy: boolean }
  | { state: 'none' }
  | { state: 'untested' }
  | { state: 'failed'; reason: string | undefined }
  | { state: 'ready' };

export function useEmailReadiness(): EmailReadiness {
  const query = useEmailSettings();
  if (query.isError)
    return {
      state: 'unknown',
      message: query.error.message,
      retry: () => void query.refetch(),
      busy: query.isFetching,
    };
  if (!query.isSuccess) return { state: 'checking' };
  const saved = query.data;
  if (saved === null) return { state: 'none' };
  if (saved.lastTest === undefined) return { state: 'untested' };
  return saved.lastTest.ok
    ? { state: 'ready' }
    : { state: 'failed', reason: saved.lastTest.error?.message };
}
