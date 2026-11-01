import { useId } from 'react';

import { cn } from '@/lib/utils';

import { CheckboxField } from './checkbox-field';

export interface CheckboxGroupOption {
  value: string;
  label: string;
}

export interface CheckboxGroupProps {
  legend: string;
  options: readonly CheckboxGroupOption[];
  value: readonly string[];
  onChange: (next: string[]) => void;
  error?: string | undefined;
  isDisabled?: boolean | undefined;
  className?: string | undefined;
}

/** A multi-select list of reasons or flags; a ticked row takes the success surface. */
export function CheckboxGroup({
  legend,
  options,
  value,
  onChange,
  error,
  isDisabled = false,
  className,
}: CheckboxGroupProps) {
  const groupId = useId();
  const errorId = `${groupId}-error`;

  const toggle = (optionValue: string, isChecked: boolean) => {
    onChange(
      isChecked
        ? [...value.filter((entry) => entry !== optionValue), optionValue]
        : value.filter((entry) => entry !== optionValue),
    );
  };

  return (
    <fieldset
      disabled={isDisabled}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      className={cn('flex flex-col gap-2', className)}
    >
      <legend className="text-muted-foreground text-caption mb-2 uppercase">{legend}</legend>
      {options.map((option, index) => {
        const isChecked = value.includes(option.value);
        return (
          <div
            key={option.value}
            className={cn(
              'rounded-inner border p-3',
              isChecked ? 'bg-success-light border-success-border' : 'border-border bg-card',
            )}
          >
            <CheckboxField
              id={`${groupId}-${String(index)}`}
              label={option.label}
              checked={isChecked}
              onChange={(event) => {
                toggle(option.value, event.target.checked);
              }}
            />
          </div>
        );
      })}
      {error ? (
        <p id={errorId} className="text-destructive text-label">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
