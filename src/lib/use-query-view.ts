import { useState } from 'react';

interface QueryLike {
  isPending: boolean;
  isError: boolean;
  isSuccess: boolean;
  error: Error | null;
}

/**
 * What a data view shows while it loads or has failed. After a failure, "Try again" makes the
 * query pending again, which would swap the error panel for a loading panel and make the button
 * disappear. Here the failure is kept until the hub answers, so the panel stays, its button
 * disabled and showing a loader, and then gives way to the data (or shows the new failure).
 */
export function useQueryView(query: QueryLike): { pending: boolean; failure: Error | undefined } {
  const [kept, setKept] = useState<Error | undefined>();
  if (query.isError && query.error !== null && kept !== query.error) setKept(query.error);
  if (query.isSuccess && kept !== undefined) setKept(undefined);
  const failure = query.isError && query.error !== null ? query.error : kept;
  return { pending: query.isPending && failure === undefined, failure };
}
