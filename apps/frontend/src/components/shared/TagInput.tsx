import { useId, useState, type KeyboardEvent } from 'react';
import { Button } from '../ui/Button';
import { CloseIcon } from '../ui/Icons';

interface TagInputProps {
  label: string;
  values: string[];
  onChange: (nextValues: string[]) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  maxItems?: number;
  disabled?: boolean;
}

export function TagInput({
  label,
  values,
  onChange,
  placeholder = 'Type an item and press Enter',
  hint,
  error,
  maxItems = 10,
  disabled = false,
}: TagInputProps) {
  const [draft, setDraft] = useState('');
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;

  const describedBy = [error ? errorId : null, hint ? hintId : null]
    .filter(Boolean)
    .join(' ');

  function addDraftTag() {
    const cleaned = draft.trim();
    if (!cleaned || values.length >= maxItems) {
      return;
    }

    const exists = values.some(
      (item) => item.toLowerCase() === cleaned.toLowerCase(),
    );
    if (!exists) {
      onChange([...values, cleaned]);
    }
    setDraft('');
  }

  function removeTag(tagToRemove: string) {
    onChange(values.filter((item) => item !== tagToRemove));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addDraftTag();
    } else if (
      event.key === 'Backspace' &&
      draft.length === 0 &&
      values.length > 0
    ) {
      onChange(values.slice(0, -1));
    }
  }

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={inputId}
        className="block text-sm font-medium text-slate-700"
      >
        {label}
      </label>

      <div className="flex gap-2">
        <input
          id={inputId}
          type="text"
          value={draft}
          disabled={disabled || values.length >= maxItems}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy || undefined}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          className={`block min-w-0 flex-1 rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
            error
              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
              : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-200'
          }`}
        />
        <Button
          type="button"
          variant="outline"
          size="md"
          disabled={disabled || !draft.trim() || values.length >= maxItems}
          onClick={addDraftTag}
        >
          Add
        </Button>
      </div>

      {values.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 pt-1" aria-label={`${label} list`}>
          {values.map((item) => (
            <li
              key={item}
              className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-800"
            >
              <span>{item}</span>
              {!disabled && (
                <button
                  type="button"
                  aria-label={`Remove ${item}`}
                  onClick={() => removeTag(item)}
                  className="rounded-full p-0.5 text-indigo-700 hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <CloseIcon className="h-3 w-3" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {hint && !error && (
        <p id={hintId} className="text-xs text-slate-500">
          {hint}
        </p>
      )}

      {error && (
        <p id={errorId} className="text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
