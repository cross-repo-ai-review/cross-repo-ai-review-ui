import { Link, isRouteErrorResponse, useRouteError } from 'react-router';
import { EmptyState, ErrorState, actionClass } from '../components/states';

export function NotFoundPage() {
  return (
    <EmptyState
      title="Page Not Found"
      action={
        <Link to="/" className={actionClass}>
          Back to overview
        </Link>
      }
    >
      There is nothing at this address.
    </EmptyState>
  );
}

// Shown when a route throws while rendering; the shell around it stays usable.
export function RouteError() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Unexpected error';
  return <ErrorState message={message} onRetry={() => window.location.reload()} />;
}
