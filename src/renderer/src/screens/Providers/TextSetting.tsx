import { useEffect, useId, useState, type ReactNode } from "react";
import { Input } from "../../components/controls";

/** A labelled text setting, saved when the user leaves it or presses Enter. */
export function TextSetting({
  label,
  hint,
  value,
  placeholder,
  mono = false,
  required = false,
  after,
  onSave,
}: {
  label: string;
  hint?: string;
  value: string;
  placeholder?: string;
  mono?: boolean;
  required?: boolean;
  after?: ReactNode;
  /** Resolves false to put the old value back. */
  onSave: (value: string) => Promise<boolean>;
}) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  async function commit() {
    const next = draft.trim();
    if (next === value || (required && !next)) return setDraft(value);
    if (!(await onSave(next))) setDraft(value);
  }
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          value={draft}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={mono ? "font-mono text-xs" : undefined}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => void commit()}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
        {after}
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="text-muted-foreground text-xs">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
