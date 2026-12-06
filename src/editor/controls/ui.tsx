import { useId, useState, type ReactNode } from "react";
import { normaliseColor } from "../../config/validate";

/** Small, accessible form controls for the editor sidebar. */

export function Section({ title, children, description }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-b border-stone-200 px-5 py-5 last:border-b-0">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-stone-500">{title}</h3>
      {description && <p className="mt-1 text-xs leading-relaxed text-stone-500">{description}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export function Field({ label, htmlFor, hint, children, aside }: { label: string; htmlFor?: string; hint?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-[13px] font-medium text-stone-800">
          {label}
        </label>
        {aside && <span className="text-xs tabular-nums text-stone-500">{aside}</span>}
      </div>
      {children}
      {hint && <p className="mt-1.5 text-xs leading-relaxed text-stone-500">{hint}</p>}
    </div>
  );
}

const inputClass =
  "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-xs outline-none transition placeholder:text-stone-400 focus:border-stone-500 focus:ring-2 focus:ring-stone-900/10";

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  hint,
  type = "text",
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: ReactNode;
  type?: "text" | "url";
  maxLength?: number;
}) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <input id={id} type={type} className={inputClass} value={value} placeholder={placeholder} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export function TextArea({ label, value, onChange, placeholder, rows = 4, maxLength }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; rows?: number; maxLength?: number }) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <textarea id={id} rows={rows} className={`${inputClass} resize-y leading-relaxed`} value={value} placeholder={placeholder} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format = (v) => String(v),
  hint,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
  hint?: ReactNode;
  onCommit?: () => void;
}) {
  const id = useId();
  const percent = ((value - min) / (max - min)) * 100;
  return (
    <Field label={label} htmlFor={id} aside={format(value)} hint={hint}>
      <input
        id={id}
        type="range"
        className="editor-range w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ "--fill": `${percent}%` } as React.CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={onCommit}
        onKeyUp={onCommit}
        aria-valuetext={format(value)}
      />
    </Field>
  );
}

export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; group?: string }>;
  onChange: (value: T) => void;
  hint?: ReactNode;
}) {
  const id = useId();
  const groups = [...new Set(options.map((o) => o.group ?? ""))];
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <select id={id} className={`${inputClass} appearance-auto`} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {groups.map((group) =>
          group ? (
            <optgroup key={group} label={group}>
              {options.filter((o) => o.group === group).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </optgroup>
          ) : (
            options.filter((o) => !o.group).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))
          ),
        )}
      </select>
    </Field>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: ReactNode; title?: string }>;
  onChange: (value: T) => void;
  hideLabel?: boolean;
}) {
  const content = (
    <div role="radiogroup" aria-label={label} className="flex rounded-md border border-stone-300 bg-stone-100 p-0.5">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            title={option.title}
            onClick={() => onChange(option.value)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-[5px] px-2 py-1.5 text-xs font-medium transition ${
              selected ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
  if (hideLabel) return content;
  return <Field label={label}>{content}</Field>;
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (value: boolean) => void; hint?: ReactNode }) {
  const id = useId();
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-medium text-stone-800">
          {label}
        </label>
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={checked}
          onClick={() => onChange(!checked)}
          className={`relative h-5 w-9 shrink-0 rounded-full transition ${checked ? "bg-stone-900" : "bg-stone-300"}`}
        >
          <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-4" : ""}`} />
        </button>
      </div>
      {hint && <p className="mt-1.5 text-xs leading-relaxed text-stone-500">{hint}</p>}
    </div>
  );
}

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  const [text, setText] = useState(value);
  const [editing, setEditing] = useState(false);
  const shown = editing ? text : value;
  return (
    <Field label={label} htmlFor={id}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-11 shrink-0 cursor-pointer rounded-md border border-stone-300 bg-white p-1"
        />
        <input
          id={id}
          className={`${inputClass} font-mono text-xs uppercase`}
          value={shown}
          onFocus={() => {
            setText(value);
            setEditing(true);
          }}
          onBlur={() => setEditing(false)}
          onChange={(e) => {
            setText(e.target.value);
            const color = normaliseColor(e.target.value);
            if (color) onChange(color);
          }}
          spellCheck={false}
          maxLength={7}
        />
      </div>
    </Field>
  );
}

export function Button({
  children,
  onClick,
  variant = "secondary",
  title,
  disabled,
  type = "button",
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  title?: string;
  disabled?: boolean;
  type?: "button" | "submit";
  className?: string;
}) {
  const styles = {
    primary: "bg-stone-900 text-white hover:bg-stone-700 border-stone-900",
    secondary: "bg-white text-stone-800 hover:bg-stone-50 border-stone-300",
    ghost: "bg-transparent text-stone-700 hover:bg-stone-100 border-transparent",
    danger: "bg-white text-red-700 hover:bg-red-50 border-stone-300",
  }[variant];
  return (
    <button
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
    >
      {children}
    </button>
  );
}

/** Grid of visual option cards (layouts, cover styles, themes). */
export function OptionCards<T extends string>({
  label,
  value,
  options,
  onChange,
  columns = 3,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; preview: ReactNode; title?: string }>;
  onChange: (value: T) => void;
  columns?: number;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            title={option.title}
            onClick={() => onChange(option.value)}
            className={`group flex flex-col items-stretch gap-1.5 rounded-lg border p-1.5 text-left transition ${
              selected ? "border-stone-900 ring-1 ring-stone-900" : "border-stone-200 hover:border-stone-400"
            }`}
          >
            <span className="block overflow-hidden rounded-[5px] bg-stone-100">{option.preview}</span>
            <span className={`px-0.5 text-[11px] leading-tight ${selected ? "font-semibold text-stone-900" : "text-stone-600"}`}>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
