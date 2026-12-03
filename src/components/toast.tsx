import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Link } from 'react-router';
import { useDialogOpen } from './dialog-open';
import { AlertIcon, CheckCircleIcon, CloseIcon, InfoIcon } from './icons';

type Kind = 'success' | 'error' | 'info';

export interface ToastAction {
  label: string;
  /** Goes to a page, or runs something; the toast closes either way. */
  to?: string;
  onClick?: () => void;
}

interface ToastItem {
  id: number;
  kind: Kind;
  text: string;
  action?: ToastAction;
}

// White text on these gradients is at least 5:1 (WCAG AA), in light and dark theme alike.
const look: Record<Kind, { gradient: string; icon: ReactNode }> = {
  success: { gradient: 'from-green-800 to-emerald-700', icon: <CheckCircleIcon /> },
  error: { gradient: 'from-red-800 to-rose-700', icon: <AlertIcon /> },
  info: { gradient: 'from-blue-800 to-sky-700', icon: <InfoIcon /> },
};

// How long a toast stays: an error, or one with something to press, stays longer.
const lifetime = (item: Omit<ToastItem, 'id'>) =>
  item.kind === 'error' ? 8_000 : item.action !== undefined ? 12_000 : 5_000;
const MAX_SHOWN = 4;

interface Toasts {
  success: (text: string, action?: ToastAction) => void;
  error: (text: string, action?: ToastAction) => void;
  info: (text: string, action?: ToastAction) => void;
}

const ToastContext = createContext<Toasts | null>(null);

/**
 * What an action did, as a message in the bottom left corner: green for success, red for a
 * failure, blue for a note. Success and notes are read out politely, a failure at once.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const dialogOpen = useDialogOpen();

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const show = useCallback((kind: Kind, text: string, action?: ToastAction) => {
    const item = { id: next.current++, kind, text, ...(action !== undefined && { action }) };
    setItems((current) => [...current, item].slice(-MAX_SHOWN));
  }, []);

  const api = useMemo<Toasts>(
    () => ({
      success: (text, action) => {
        show('success', text, action);
      },
      error: (text, action) => {
        show('error', text, action);
      },
      info: (text, action) => {
        show('info', text, action);
      },
    }),
    [show],
  );

  return (
    <ToastContext value={api}>
      {children}
      {/* Bottom left, or above the button row of a dialog (about 6rem tall) while one is open. */}
      <div
        className={`pointer-events-none fixed left-4 z-[70] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 ${dialogOpen ? 'bottom-28' : 'bottom-4'}`}
      >
        {items.map((item) => (
          <ToastView key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext>
  );
}

function ToastView({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss(item.id);
    }, lifetime(item));
    return () => {
      clearTimeout(timer);
    };
  }, [item, onDismiss]);

  const { gradient, icon } = look[item.kind];
  const close = () => {
    onDismiss(item.id);
  };
  const actionClass =
    'inline-flex min-h-11 items-center rounded-md border border-white/60 px-3 font-medium text-white hover:bg-white/15';

  return (
    <div
      role={item.kind === 'error' ? 'alert' : 'status'}
      data-kind={item.kind}
      className={`pointer-events-auto flex items-start gap-3 rounded-lg bg-gradient-to-r ${gradient} p-3 text-white shadow-lg`}
    >
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
        <p className="break-words">{item.text}</p>
        {item.action?.to !== undefined && (
          <Link to={item.action.to} onClick={close} className={actionClass}>
            {item.action.label}
          </Link>
        )}
        {item.action?.onClick !== undefined && (
          <button
            type="button"
            className={actionClass}
            onClick={() => {
              item.action?.onClick?.();
              close();
            }}
          >
            {item.action.label}
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={close}
        aria-label="Dismiss message"
        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md hover:bg-white/15"
      >
        <CloseIcon />
      </button>
    </div>
  );
}

export function useToast(): Toasts {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast needs a ToastProvider above it');
  return context;
}
