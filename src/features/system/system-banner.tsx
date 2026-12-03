import { Link, useLocation } from 'react-router';
import { AlertIcon } from '../../components/icons';
import { hasRole } from '../../lib/roles';
import { useSession } from '../session/session';
import { useSystemStatus } from './use-system';

/**
 * A bar under the header, for admins only, that says when something the hub needs is down or late,
 * so an admin who is not looking at the System screen still hears that scans are stuck.
 */
export function SystemBanner() {
  const session = useSession();
  const location = useLocation();
  const isAdmin = session.status === 'signed-in' && hasRole(session.role, 'admin');
  const query = useSystemStatus({ enabled: isAdmin, intervalMs: 30_000 });
  const status = query.data;
  if (
    !isAdmin ||
    status === undefined ||
    status.overall === 'ok' ||
    location.pathname === '/system'
  )
    return null;

  const problems = status.components.filter((c) => c.status === 'down' || c.status === 'degraded');
  const first = problems[0];
  // Settings that wait for a restart are not something late: it says so in its own words.
  const restartOnly = status.overall === 'degraded' && first?.id === 'settings';
  const gradient =
    status.overall === 'down' ? 'from-red-800 to-rose-700' : 'from-amber-800 to-orange-700';
  return (
    <div
      role="status"
      data-overall={status.overall}
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 bg-gradient-to-r ${gradient} px-4 py-2 text-white`}
    >
      <AlertIcon />
      <p className="min-w-0 flex-1">
        {restartOnly
          ? first?.summary
          : `${status.overall === 'down' ? 'Something is down' : 'Something is late'}${
              first !== undefined
                ? `: ${first.name}, ${first.summary.charAt(0).toLowerCase()}${first.summary.slice(1)}`
                : ''
            }`}
        {problems.length > 1 && ` (and ${String(problems.length - 1)} more)`}.
      </p>
      <Link to="/system" className="inline-flex min-h-11 items-center font-medium underline">
        Open System Status
      </Link>
    </div>
  );
}
