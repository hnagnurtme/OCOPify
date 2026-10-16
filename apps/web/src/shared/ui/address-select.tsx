import { Select, type SelectOption } from './select';

export interface AddressLevel {
  label: string;
  value: string;
  options: SelectOption[];
  /** Options still loading: the control is disabled rather than showing an empty list. */
  isLoading?: boolean | undefined;
  error?: string | undefined;
  onChange: (value: string) => void;
}

export interface AddressSelectProps {
  /** Ordered outermost to innermost, e.g. province → district → ward. */
  levels: AddressLevel[];
  className?: string | undefined;
}

/**
 * A cascading administrative address.
 *
 * The cascade is the whole point: picking a new province has to clear the
 * district and ward, or the form posts a combination that does not exist and
 * the shipping rate is computed for the wrong place. The reset belongs to the
 * caller that owns the form state — this primitive only enforces the second
 * half, that a level whose parent is unset cannot be opened.
 */
export function AddressSelect({ levels, className }: AddressSelectProps) {
  return (
    <div className={className}>
      {levels.map((level, index) => {
        const parent = index === 0 ? undefined : levels[index - 1];
        // A level is reachable only once its parent has an answer, so the order
        // of the controls is also the order they become usable.
        const isBlocked = parent?.value === '';

        return (
          <Select
            key={level.label}
            label={level.label}
            value={level.value}
            options={level.options}
            error={level.error}
            disabled={isBlocked || level.isLoading === true}
            onChange={(event) => {
              level.onChange(event.target.value);
            }}
          />
        );
      })}
    </div>
  );
}
