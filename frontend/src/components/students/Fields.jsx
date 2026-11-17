import { useEffect, useId, useRef, useState } from "react";
import api from "../../api/axios";
import { Input } from "../ui/input";
import "../../styles/student-profile.css"; // the profile-* classes below; the student record shows these fields without the edit form's own import
export function Field({
  label,
  name,
  value,
  onChange,
  error,
  type = "text",
  hint,
  ...props
}) {
  const uid = useId();
  const id = name || uid;
  return (
    <div className="profile-field min-w-0 space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <Input
        id={id}
        name={name}
        type={type}
        value={
          type === "date" ? String(value || "").slice(0, 10) : (value ?? "")
        }
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error}
        aria-describedby={
          error ? `${id}-error` : hint ? `${id}-hint` : undefined
        }
        {...props}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
export function SelectField({
  label,
  name,
  value,
  onChange,
  options,
  placeholder = "Select",
  error,
  disabled = false,
}) {
  const uid = useId();
  const id = name || uid;
  return (
    <div className="profile-field min-w-0 space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        aria-invalid={!!error}
        className="h-10 w-full rounded-md border bg-background px-3 text-sm disabled:opacity-60"
      >
        <option value="">{placeholder}</option>
        {Object.entries(options).map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
export function LocationSelect({
  label,
  name,
  value,
  displayValue,
  onChange,
  kind = "countries",
  country = "",
  region = "",
  nationality = false,
  error,
  disabled = false,
}) {
  const uid = useId(),
    id = name || uid;
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(""),
    [items, setItems] = useState([]),
    [total, setTotal] = useState(0),
    [loading, setLoading] = useState(false),
    [failure, setFailure] = useState(""),
    [index, setIndex] = useState(0);
  const search = useRef(null),
    trigger = useRef(null);
  useEffect(() => {
    if (!open) return;
    search.current?.focus();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    setFailure("");
    const timer = setTimeout(
      () =>
        api
          .get("/students/locations", {
            params: { kind, country, region, q: query },
          })
          .then((r) => {
            if (alive) {
              setItems(r.data.data.items);
              setTotal(r.data.data.total);
              setIndex(0);
            }
          })
          .catch(() => {
            if (alive)
              setFailure(
                "Locations could not be loaded. Retry or use manual entry.",
              );
          })
          .finally(() => {
            if (alive) setLoading(false);
          }),
      180,
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [open, query, kind, country, region]);
  const choose = (item) => {
    onChange(item || { value: "", label: "" });
    setOpen(false);
    setQuery("");
    trigger.current?.focus();
  };
  const itemLabel = (item) =>
    nationality
      ? `${item.nationality || item.label} (${item.label})`
      : item.label;
  return (
    <div
      className="profile-field relative min-w-0 space-y-1"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <label id={`${id}-label`} className="block text-sm font-medium">
        {label}
      </label>
      <button
        ref={trigger}
        id={id}
        type="button"
        role="combobox"
        aria-labelledby={`${id}-label`}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-invalid={!!error}
        disabled={disabled}
        className="min-h-10 w-full rounded-md border bg-background px-3 py-2 text-left text-sm disabled:opacity-60"
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {displayValue || value || `Select ${label.toLowerCase()}`}
        <span aria-hidden className="float-right ml-2">
          ⌄
        </span>
      </button>
      {open && (
        <div className="absolute z-40 w-full min-w-48 rounded-md border bg-background p-2 shadow-lg">
          <Input
            ref={search}
            aria-label={`Search ${label}`}
            value={query}
            placeholder="Type to search…"
            aria-controls={`${id}-list`}
            aria-activedescendant={
              items[index] ? `${id}-option-${index}` : undefined
            }
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (["ArrowDown", "ArrowUp"].includes(e.key)) {
                e.preventDefault();
                setIndex((i) =>
                  Math.max(
                    0,
                    Math.min(
                      items.length - 1,
                      i + (e.key === "ArrowDown" ? 1 : -1),
                    ),
                  ),
                );
              }
              if (e.key === "Enter" && items[index]) {
                e.preventDefault();
                choose(items[index]);
              }
              if (e.key === "Escape") {
                setOpen(false);
                trigger.current?.focus();
              }
            }}
          />
          <div
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            className="mt-2 max-h-52 overflow-auto"
          >
            <button
              type="button"
              className="block w-full p-2 text-left text-sm text-muted-foreground"
              onClick={() => choose(null)}
            >
              Clear selection
            </button>
            {items.map((item, i) => (
              <button
                type="button"
                role="option"
                id={`${id}-option-${i}`}
                aria-selected={item.value === value}
                className={`block w-full rounded p-2 text-left text-sm hover:bg-accent ${i === index ? "bg-accent" : ""}`}
                key={item.value}
                onClick={() => choose(item)}
              >
                {itemLabel(item)}
              </button>
            ))}
          </div>
          <p role="status" className="p-1 text-xs text-muted-foreground">
            {failure ||
              (loading
                ? "Loading…"
                : !items.length
                  ? "No matching locations"
                  : total > items.length
                    ? "Type more letters to narrow the results"
                    : "")}
          </p>
        </div>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
