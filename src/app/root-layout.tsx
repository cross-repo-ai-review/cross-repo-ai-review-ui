import { Outlet } from 'react-router';
import { ToastProvider } from '../components/toast';

// Around every route, so the toasts (which can link to a page) have a router above them.
export function RootLayout() {
  return (
    <ToastProvider>
      <div className="flex min-h-dvh flex-col">
        <div className="flex flex-1 flex-col">
          <Outlet />
        </div>
      </div>
    </ToastProvider>
  );
}
