import { useEffect, useId, useRef, useState } from 'react';
import { titleCase } from '../lib/title-case';
import { SearchIcon } from './icons';

/** A search field that tells its page what was typed once typing has paused. */
export function SearchBox({
  label,
  onSearch,
  debounceMs = 300,
  initialValue = '',
}: {
  label: string;
  /** Called with the trimmed text; an empty string means no search. */
  onSearch: (text: string) => void;
  debounceMs?: number;
  /** What the field starts with, when the page was reached with a search. */
  initialValue?: string;
}) {
  const id = useId();
  const [text, setText] = useState(initialValue);
  const sent = useRef(initialValue.trim());

  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed === sent.current) return;
    const timer = setTimeout(() => {
      sent.current = trimmed;
      onSearch(trimmed);
    }, debounceMs);
    return () => {
      clearTimeout(timer);
    };
  }, [text, debounceMs, onSearch]);

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {titleCase(label)}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted">
          <SearchIcon />
        </span>
        <input
          id={id}
          type="search"
          value={text}
          autoComplete="off"
          spellCheck={false}
          maxLength={100}
          onChange={(e) => {
            setText(e.target.value);
          }}
          className="min-h-11 w-full rounded-md border border-border bg-surface pl-10 pr-3 text-base sm:w-72"
        />
      </div>
    </div>
  );
}
