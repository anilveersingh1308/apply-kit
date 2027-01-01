"use client";

import { Check, ChevronDown, CircleAlert, LoaderCircle, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

export const Spinner = ({ size = 18 }: { size?: number }) => (
  <LoaderCircle size={size} className="animate-spin" aria-hidden />
);

export function ErrorText({ id, children }: { id?: string; children: ReactNode }) {
  return children ? (
    <p id={id} role="alert" className="mt-2 flex items-start gap-2 text-sm font-medium text-danger">
      <CircleAlert size={17} className="mt-0.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  ) : null;
}

/** Two to four choices, all visible. Native radio buttons keep the keyboard behaviour. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel,
}: {
  label: string;
  value: T;
  options: readonly { id: T; name: string }[];
  onChange: (v: T) => void;
  hideLabel?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? "sr-only" : "mb-1.5 text-sm font-semibold"}>{label}</legend>
      <div className="flex rounded-xl border border-line bg-soft p-1">
        {options.map((o) => (
          <label
            key={o.id}
            className="relative flex min-h-10 flex-1 items-center justify-center rounded-lg px-3 text-center text-sm font-semibold text-muted has-checked:bg-surface has-checked:text-ink has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-accent"
          >
            <input
              type="radio"
              name={name}
              className="absolute inset-0 cursor-pointer opacity-0"
              checked={value === o.id}
              onChange={() => onChange(o.id)}
            />
            {o.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function CheckRow({
  title,
  hint,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange?: (v: boolean) => void;
}) {
  return (
    <label className="relative flex min-h-12 items-start gap-3 rounded-xl border border-line bg-surface p-3 has-checked:border-accent has-checked:bg-[#f4f7ff] has-disabled:opacity-80 has-focus-visible:outline-2 has-focus-visible:outline-accent">
      <input
        type="checkbox"
        className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.checked)}
      />
      <span
        aria-hidden
        className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border border-[#8a99b0] bg-surface text-white peer-checked:border-accent peer-checked:bg-accent"
      >
        <Check size={14} strokeWidth={3} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold wrap-anywhere">{title}</span>
        {hint ? <span className="line-clamp-2 text-sm text-muted">{hint}</span> : null}
      </span>
    </label>
  );
}

export function Panel({
  open,
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.open) d.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={wide ? "panel panel-wide" : "panel"}
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      {open ? (
        <div className="flex max-h-[inherit] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-line py-2 pr-2 pl-5">
            <h2 id={id} className="text-lg font-bold">
              {title}
            </h2>
            <button type="button" className="btn btn-quiet" onClick={onClose} aria-label="Close">
              <X size={20} aria-hidden />
            </button>
          </div>
          <div className="min-h-0 overflow-y-auto p-5">{children}</div>
          {footer ? <div className="border-t border-line p-4">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  );
}

/** A searchable list for long choices. It opens as a sheet on phones. */
export function Picker({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  const found = options.filter((o) => o.toLowerCase().includes(query.trim().toLowerCase()));
  const typed = query.trim();
  const shown = found.length || typed.length < 3 ? found : [typed];
  const choose = (v: string) => {
    onChange(v);
    setOpen(false);
  };
  const move = (to: number) => {
    const next = Math.max(0, Math.min(shown.length - 1, to));
    setActive(next);
    list.current?.children[next]?.scrollIntoView({ block: "nearest" });
  };
  return (
    <div>
      <span id={`${id}-l`} className="mb-1.5 block text-sm font-semibold">
        {label}
      </span>
      <button
        type="button"
        className="field flex items-center justify-between gap-2 text-left"
        aria-labelledby={`${id}-l ${id}-v`}
        aria-haspopup="dialog"
        onClick={() => {
          setQuery("");
          setActive(Math.max(0, options.indexOf(value)));
          setOpen(true);
        }}
      >
        <span id={`${id}-v`} className="truncate">
          {value}
        </span>
        <ChevronDown size={18} className="shrink-0 text-muted" aria-hidden />
      </button>
      <Panel open={open} title={label} onClose={() => setOpen(false)}>
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute top-3.5 left-3.5 text-muted" aria-hidden />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={shown.length ? `${id}-${active}` : undefined}
            aria-label={`Search ${label.toLowerCase()}`}
            className="field pl-10"
            placeholder="Type to search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") move(active + 1);
              else if (e.key === "ArrowUp") move(active - 1);
              else if (e.key === "Enter" && shown[active]) choose(shown[active]);
              else return;
              e.preventDefault();
            }}
          />
        </div>
        <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label} className="mt-3 max-h-80 overflow-y-auto">
          {shown.map((o, i) => (
            <li
              key={o}
              id={`${id}-${i}`}
              role="option"
              aria-selected={o === value}
              onClick={() => choose(o)}
              onPointerMove={() => setActive(i)}
              className={`flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 ${i === active ? "bg-soft" : ""}`}
            >
              <span>{found.length ? o : `Use “${o}”`}</span>
              {o === value ? <Check size={18} className="text-accent" aria-hidden /> : null}
            </li>
          ))}
        </ul>
        {shown.length ? null : <p className="mt-3 text-muted">No match yet. Keep typing to use your own.</p>}
      </Panel>
    </div>
  );
}

type Note = { id: number; text: string; bad?: boolean };
let notes: Note[] = [];
const watchers = new Set<() => void>();
const none: Note[] = [];
const tell = () => watchers.forEach((w) => w());
export function toast(text: string, bad = false) {
  const note = { id: Date.now() + Math.random(), text, bad };
  notes = [...notes.slice(-2), note];
  tell();
  setTimeout(
    () => {
      notes = notes.filter((n) => n !== note);
      tell();
    },
    bad ? 7000 : 3200,
  );
}
export function Toasts() {
  const shown = useSyncExternalStore(
    (w) => {
      watchers.add(w);
      return () => void watchers.delete(w);
    },
    () => notes,
    () => none,
  );
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-24 z-50 grid justify-items-center gap-2 lg:bottom-6 print:hidden"
    >
      {shown.map((n) => (
        <p
          key={n.id}
          className={`max-w-md rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-lg ${n.bad ? "bg-danger" : "bg-ink"}`}
        >
          {n.text}
        </p>
      ))}
    </div>
  );
}

export function useBusy() {
  const [busy, setBusy] = useState("");
  const run = async (name: string, job: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(name);
    try {
      await job();
    } catch (e) {
      toast(e instanceof Error && e.message ? e.message : "That didn't work. Try again.", true);
    } finally {
      setBusy("");
    }
  };
  return [busy, run] as const;
}
