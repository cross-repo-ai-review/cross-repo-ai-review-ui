/** What the hub said when it refused a call: its stable code and a message fit to show a person. */
export function hubError(error: unknown): { code: string; message: string } {
  const body = (error as { error?: { code?: string; message?: string } } | undefined)?.error;
  return {
    code: body?.code ?? 'UNKNOWN',
    message: body?.message ?? 'The hub did not accept that. Try again.',
  };
}
