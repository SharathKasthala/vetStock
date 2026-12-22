import { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { listMedicines, type MedicineListItem } from '@/api/medicines';

type Props = {
  /** Called when the user picks a medicine. The box then clears for the next search. */
  onSelect: (medicine: MedicineListItem) => void;
  placeholder?: string;
  autoFocus?: boolean;
  label?: string;
};

/**
 * Search box for active medicines (by name or code) with a dropdown of matches.
 * Keyboard: ↑ ↓ to move, Enter to pick, Esc to close.
 * Used by Purchases now and Billing later.
 */
export function MedicineSearch({
  onSelect,
  placeholder = 'Search medicine by name or code',
  autoFocus,
  label = 'Search medicine',
}: Props) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clear a pending "close" from an earlier blur so it can't hide a fresh search.
  function cancelClose() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }

  // Wait until typing pauses before asking the server.
  useEffect(() => {
    const t = setTimeout(() => setTerm(text.trim()), 200);
    return () => clearTimeout(t);
  }, [text]);

  const { data, isFetching } = useQuery({
    queryKey: ['medicines', 'search', term],
    queryFn: () => listMedicines({ search: term, status: 'active', pageSize: 8 }),
    enabled: term.length > 0,
  });

  const results = term ? (data?.rows ?? []) : [];

  function pick(m: MedicineListItem) {
    onSelect(m);
    setText('');
    setTerm('');
    setOpen(false);
    setHighlight(0);
    inputRef.current?.focus();
  }

  return (
    <div className="relative">
      <input
        ref={inputRef}
        aria-label={label}
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          cancelClose();
          setText(e.target.value);
          setOpen(true);
          setHighlight(0);
        }}
        onFocus={() => {
          cancelClose();
          setOpen(true);
        }}
        onBlur={() => {
          closeTimer.current = setTimeout(() => setOpen(false), 150);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHighlight((h) => Math.min(h + 1, results.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlight((h) => Math.max(h - 1, 0));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (results[highlight]) pick(results[highlight]);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        className="w-full rounded-lg border-[1.5px] border-brand bg-white px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-brand/20"
      />

      {open && term && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-lg border border-line bg-white py-1 shadow-lg"
        >
          {results.length === 0 && (
            <li className="px-3.5 py-2.5 text-sm text-ink-muted">
              {isFetching ? 'Searching…' : 'No active medicine found'}
            </li>
          )}
          {results.map((m, i) => (
            <li
              key={m.id}
              role="option"
              aria-selected={i === highlight}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(m);
              }}
              onMouseEnter={() => setHighlight(i)}
              className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2 text-sm ${
                i === highlight ? 'bg-brand-tint' : ''
              }`}
            >
              <span>
                <span className="font-medium">{m.name}</span>
                <span className="ml-2 text-xs text-ink-muted">{m.code}</span>
              </span>
              <span className="text-xs text-ink-muted">{m.categoryName ?? ''}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}