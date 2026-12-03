import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { Copyright } from '../components/copyright';
import {
  AuditIcon,
  CloseIcon,
  HomeIcon,
  MenuIcon,
  ProviderIcon,
  RepoIcon,
  SettingsIcon,
  ReviewIcon,
  AnalyticsIcon,
  ScanIcon,
  UsesIcon,
} from '../components/icons';
import { SystemBanner } from '../features/system/system-banner';
import { UserMenu } from '../features/session/user-menu';
import { hasRole } from '../lib/roles';
import { useSession } from '../features/session/session';
import { navItems, type NavIcon } from './nav';

const icons: Record<NavIcon, ReactNode> = {
  home: <HomeIcon />,
  repos: <RepoIcon />,
  scans: <ScanIcon />,
  providers: <ProviderIcon />,
  audit: <AuditIcon />,
  settings: <SettingsIcon />,
  uses: <UsesIcon />,
  reviews: <ReviewIcon />,
  analytics: <AnalyticsIcon />,
};

const linkClass =
  (collapsed: boolean) =>
  ({ isActive }: { isActive: boolean }) =>
    `flex min-h-11 items-center gap-3 rounded-md px-3 ${collapsed ? 'justify-center' : ''} ${
      isActive ? 'bg-accent text-accent-fg font-medium' : 'hover:bg-surface-muted'
    }`;

/** Every link has an icon; collapsed, only the icon shows and the name is still read out. */
function NavList({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const session = useSession();
  const { pathname } = useLocation();
  const role = session.status === 'signed-in' ? session.role : undefined;
  const items = navItems.filter(
    (item) => item.minRole === undefined || (role !== undefined && hasRole(role, item.minRole)),
  );
  return (
    <nav aria-label="Main">
      <ul className="flex flex-col gap-1">
        {items.map((item) => {
          const content = (
            <>
              {icons[item.icon]}
              <span className={collapsed ? 'sr-only' : ''}>{item.label}</span>
            </>
          );
          const where = item.landing?.(role) ?? item.to;
          // An entry that groups several screens stays lit on any of them, which a NavLink to one
          // address cannot do, so it is a plain link that says for itself which page it is.
          const inArea = item.area?.some((p) => pathname === p || pathname.startsWith(`${p}/`));
          return (
            <li key={item.to}>
              {item.area === undefined ? (
                <NavLink
                  to={where}
                  end={item.end}
                  className={linkClass(collapsed)}
                  onClick={onNavigate}
                  {...(collapsed && { title: item.label })}
                >
                  {content}
                </NavLink>
              ) : (
                <Link
                  to={where}
                  className={linkClass(collapsed)({ isActive: inArea === true })}
                  aria-current={inArea === true ? 'page' : undefined}
                  onClick={onNavigate}
                  {...(collapsed && { title: item.label })}
                >
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const COLLAPSED_KEY = 'crar.nav-collapsed';

// A convenience only: it works without storage.
function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

function saveCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(COLLAPSED_KEY, String(collapsed));
  } catch {
    // Not remembered; the sidebar still works.
  }
}

// The logo and the name are one link to the Overview.
function Brand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link to="/" onClick={onNavigate} className="flex min-w-0 items-center gap-2">
      <img
        src="/favicon.svg"
        alt=""
        width={32}
        height={32}
        className="size-8 shrink-0 rounded-md bg-logo-tile p-0.5"
      />
      <span className="truncate font-semibold">Cross-Repo AI Review</span>
    </Link>
  );
}

// The header spans the whole width. Below it, from the `md` width, a sidebar that collapses to
// icons; on phones the navigation is a drawer instead. While the drawer is open everything behind
// it is `inert`, which keeps keyboard focus inside it.
export function Shell() {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open) closeButton.current?.focus();
    else if (wasOpen.current) menuButton.current?.focus();
    wasOpen.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const toggleSidebar = () => {
    saveCollapsed(!collapsed);
    setCollapsed(!collapsed);
  };

  return (
    <div className="fixed inset-0 flex flex-col overflow-clip">
      <div inert={open} className="flex min-h-0 flex-1 flex-col">
        <header className="flex w-full shrink-0 items-center gap-3 border-b border-border px-4 py-2">
          <button
            ref={menuButton}
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
            aria-expanded={open}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-border md:hidden"
          >
            <MenuIcon />
          </button>
          <Brand />
          <div className="ml-auto">
            <UserMenu />
          </div>
        </header>
        <SystemBanner />
        <div className="flex min-h-0 flex-1">
          <aside
            className={`hidden shrink-0 overflow-y-auto overscroll-contain border-r border-border p-2 md:flex md:flex-col ${
              collapsed ? 'w-16' : 'w-64'
            }`}
          >
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
              aria-expanded={!collapsed}
              className={`mb-2 flex min-h-11 w-full items-center rounded-md px-3 hover:bg-surface-muted ${
                collapsed ? 'justify-center' : ''
              }`}
            >
              <MenuIcon />
            </button>
            <NavList collapsed={collapsed} />
            <Copyright collapsed={collapsed} />
          </aside>
          <div className="min-w-0 flex-1 overflow-y-auto overscroll-contain">
            <main className="w-full px-4 py-6 sm:px-8 lg:px-12">
              <Outlet />
            </main>
          </div>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          {/* A button for a pointer only: keyboard users have the close button and Escape. */}
          <button
            type="button"
            data-testid="drawer-backdrop"
            aria-hidden="true"
            tabIndex={-1}
            className="absolute inset-0 bg-black/50"
            onClick={() => setOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col gap-4 bg-surface p-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <Brand onNavigate={() => setOpen(false)} />
              <button
                ref={closeButton}
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close navigation"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md"
              >
                <CloseIcon />
              </button>
            </div>
            <NavList onNavigate={() => setOpen(false)} />
            <Copyright />
          </div>
        </div>
      )}
    </div>
  );
}
