import type { ReactNode } from 'react';

/**
 * A link to a page that is not part of this tool. It opens in a new tab, so the person keeps their
 * place and a half-filled form, and the opened page gets no handle on this one (CLAUDE.md,
 * section 4). A link inside the tool is a router `Link` instead.
 */
export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="underline">
      {children}
    </a>
  );
}
