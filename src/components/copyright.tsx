const TEXT = '© 2026 Prostil Hardi. Released under the MIT License.';

// Sits at the bottom of the left navigation. Collapsed to icons there is no room for the sentence,
// so only the symbol shows and the full text is still read out and shown as a tooltip.
export function Copyright({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <p
      className={`mt-auto pt-4 text-xs text-fg-muted ${collapsed ? 'text-center' : 'px-3'}`}
      {...(collapsed && { title: TEXT })}
    >
      {collapsed ? (
        <>
          <span aria-hidden="true">©</span>
          <span className="sr-only">{TEXT}</span>
        </>
      ) : (
        TEXT
      )}
    </p>
  );
}
