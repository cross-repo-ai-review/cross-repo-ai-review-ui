import type { RouteObject } from 'react-router';
import { EmailSettingsPage } from '../features/email/email-settings-page';
import { GitHubPage } from '../features/github/github-page';
import { AnalyticsPage } from '../features/analytics/analytics-page';
import { ProvidersPage } from '../features/providers/providers-page';
import { ContractPage } from '../features/uses/contract-page';
import { ReviewPage } from '../features/reviews/review-page';
import { ReviewsPage } from '../features/reviews/reviews-page';
import { UsesPage } from '../features/uses/uses-page';
import { SettingsLayout } from '../features/settings/settings-layout';
import { SettingsPage } from '../features/settings/settings-page';
import { AuditPage } from '../features/audit/audit-page';
import { SystemPage } from '../features/system/system-page';
import { RepoConfigPage } from '../features/repos/repo-config-page';
import { RepoDetailPage } from '../features/repos/repo-detail-page';
import { ReposPage } from '../features/repos/repos-page';
import { ScansPage } from '../features/scans/scans-page';
import { UsersPage } from '../features/users/users-page';
import { RequireRole } from '../features/session/require-role';
import { OverviewPage } from '../features/overview/overview-page';
import { ChangePasswordPage } from '../features/session/change-password-page';
import { SignInPage } from '../features/session/sign-in-page';
import { RequireSession } from '../features/session/require-session';
import { RootLayout } from './root-layout';
import { NotFoundPage, RouteError } from './route-pages';
import { Shell } from './shell';

// The routes around a set of pages: the sign-in page, then everything else behind a session and
// inside the shell. Tests call this with their own pages.
export function makeRoutes(pages: RouteObject[]): RouteObject[] {
  return [
    {
      element: <RootLayout />,
      children: [
        // The only page that does not need a session.
        { path: '/sign-in', element: <SignInPage /> },
        {
          element: <RequireSession />,
          children: [
            // Without the shell: for a new account it is the only page there is.
            { path: '/change-password', element: <ChangePasswordPage /> },
            { element: <Shell />, errorElement: <RouteError />, children: pages },
          ],
        },
      ],
    },
  ];
}

export const routes = makeRoutes([
  { index: true, element: <OverviewPage /> },
  { path: 'repos', element: <ReposPage /> },
  { path: 'repos/:repoId', element: <RepoDetailPage /> },
  { path: 'repos/:repoId/config', element: <RepoConfigPage /> },
  { path: 'scans', element: <ScansPage /> },
  { path: 'reviews', element: <ReviewsPage /> },
  { path: 'analytics', element: <AnalyticsPage /> },
  { path: 'reviews/:repo/:pr/:headSha', element: <ReviewPage /> },
  { path: 'uses', element: <UsesPage /> },
  { path: 'uses/contract', element: <ContractPage /> },
  { path: 'providers', element: <ProvidersPage /> },
  {
    path: 'audit',
    element: (
      <RequireRole atLeast="auditor">
        <AuditPage />
      </RequireRole>
    ),
  },
  // The screens under Settings share the pills at their top (GitHub, Email, System, Platform, People).
  {
    element: <SettingsLayout />,
    children: [
      {
        path: 'settings/github',
        element: (
          <RequireRole atLeast="admin">
            <GitHubPage />
          </RequireRole>
        ),
      },
      {
        path: 'settings/email',
        element: (
          <RequireRole atLeast="admin">
            <EmailSettingsPage />
          </RequireRole>
        ),
      },
      {
        path: 'system',
        element: (
          <RequireRole atLeast="admin">
            <SystemPage />
          </RequireRole>
        ),
      },
      { path: 'settings/platform', element: <SettingsPage /> },
      {
        path: 'users',
        element: (
          <RequireRole atLeast="admin">
            <UsersPage />
          </RequireRole>
        ),
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);
