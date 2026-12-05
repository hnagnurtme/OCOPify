import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { MoreHorizontal, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { Action, AppAbility, Subject } from '@repo/shared-types';

import { useAbility } from '@/lib/auth';
import { cn } from '@/lib/utils';
import {
  Button,
  ConfirmDialog,
  CONTROL_HEIGHT,
  CONTROL_SIZE,
  EmptyCell,
  FOCUS_RING,
  FOCUS_RING_INSET,
  Spinner,
  buttonVariants,
  type ButtonSize,
  type ButtonVariant,
} from '@/shared/ui';

import { ActionTooltip } from './action-tooltip';

type AbilitySubject = Parameters<AppAbility['can']>[1];

export interface RowActionConfirm {
  title: string;
  message: string;
  confirmLabel?: string | undefined;
  cancelLabel?: string | undefined;
  tone?: 'danger' | 'default' | undefined;
}

export interface RowActionPermission {
  I: Action;
  a?: Subject | undefined;
  /** Always pass `subject('Entity', instance)` when ownership conditions apply (ADR-0004). */
  this?: AbilitySubject | undefined;
  field?: string | undefined;
  mode?: 'hide' | 'disable' | undefined;
  reason?: string | undefined;
}

export interface RowActionItem {
  key: string;
  label: string;
  icon: LucideIcon;
  /** Renders a real `<Link>` so middle-click and "Open in new tab" work. */
  to?: string | undefined;
  /** Replaces the current history entry when navigating via `to`. */
  replace?: boolean | undefined;
  /** Opens an external document/scan safely in a new browser tab. */
  externalHref?: string | undefined;
  onClick?: (() => unknown) | undefined;
  tone?: 'default' | 'primary' | 'danger' | undefined;
  /**
   * - `'inline'`: always rendered as a visible control on the row.
   * - `'menu'`: always placed inside the `'...'` overflow menu.
   * - `'auto'` (default): inline when total actions fit `maxInline`, otherwise
   *   overflowed into `'...'`.
   */
  placement?: 'inline' | 'menu' | 'auto' | undefined;
  /** Shows the text label next to the icon for a primary workflow step (e.g. "Xác nhận đơn"). */
  showLabelInline?: boolean | undefined;
  isLoading?: boolean | undefined;
  hidden?: boolean | undefined;
  disabled?: boolean | undefined;
  /** Tooltip / menu explanation shown when `disabled` is true. */
  disabledReason?: string | undefined;
  confirm?: RowActionConfirm | undefined;
  permission?: RowActionPermission | undefined;
}

interface ResolvedRowAction extends RowActionItem {
  isDisabled: boolean;
  resolvedReason: string | undefined;
}

export interface RowActionsProps {
  actions: readonly RowActionItem[];
  /** Maximum inline controls before secondary actions collapse into `'...'` (default: 2). */
  maxInline?: 1 | 2 | 3 | undefined;
  moreLabel?: string | undefined;
  /** Renders `EmptyCell` (`—`) when every action on the row is hidden (default: true). */
  showEmptyPlaceholder?: boolean | undefined;
}

function inlineToneClass(tone: RowActionItem['tone']): string {
  if (tone === 'danger') {
    return 'border-border-strong bg-card text-foreground-secondary hover:bg-destructive-light hover:text-destructive hover:border-destructive-border';
  }
  if (tone === 'primary') {
    return 'border-primary bg-primary text-primary-foreground hover:bg-primary-hover';
  }
  return 'border-border-strong bg-card text-foreground-secondary hover:bg-muted hover:text-foreground';
}

function InlineActionControl({
  action,
  onTrigger,
}: {
  action: ResolvedRowAction;
  onTrigger: (item: ResolvedRowAction) => void;
}) {
  const Icon = action.icon;
  const tooltipText =
    action.isDisabled && action.resolvedReason !== undefined ? action.resolvedReason : action.label;
  const isDescription = action.isDisabled && action.resolvedReason !== undefined;

  if (action.showLabelInline === true) {
    const variant: ButtonVariant =
      action.tone === 'primary' ? 'primary' : action.tone === 'danger' ? 'destructive' : 'outline';

    if (action.to !== undefined && !action.isDisabled && action.confirm === undefined) {
      return (
        <Link
          to={action.to}
          replace={action.replace === true}
          className={buttonVariants({ variant, size: 'sm' })}
        >
          <Icon aria-hidden="true" className="size-4" />
          {action.label}
        </Link>
      );
    }

    const buttonNode = (
      <Button
        size="sm"
        variant={variant}
        isLoading={action.isLoading === true}
        disabled={action.isDisabled}
        onClick={() => {
          onTrigger(action);
        }}
      >
        {action.isLoading === true ? null : <Icon aria-hidden="true" className="size-4" />}
        {action.label}
      </Button>
    );

    if (!isDescription) return buttonNode;

    return (
      <ActionTooltip content={tooltipText} isDescription>
        {buttonNode}
      </ActionTooltip>
    );
  }

  const baseIconClasses = cn(
    'rounded-control inline-flex shrink-0 cursor-pointer items-center justify-center border transition-colors',
    'disabled:pointer-events-none disabled:opacity-50',
    CONTROL_SIZE.sm,
    inlineToneClass(action.tone),
    FOCUS_RING,
  );

  if (action.to !== undefined && !action.isDisabled && action.confirm === undefined) {
    return (
      <ActionTooltip content={tooltipText}>
        <Link
          to={action.to}
          replace={action.replace === true}
          aria-label={action.label}
          className={baseIconClasses}
        >
          <Icon aria-hidden="true" className="size-4" />
        </Link>
      </ActionTooltip>
    );
  }

  if (action.externalHref !== undefined && !action.isDisabled && action.confirm === undefined) {
    return (
      <ActionTooltip content={tooltipText}>
        <a
          href={action.externalHref}
          target="_blank"
          rel="noreferrer"
          aria-label={action.label}
          className={baseIconClasses}
        >
          <Icon aria-hidden="true" className="size-4" />
        </a>
      </ActionTooltip>
    );
  }

  const iconButton = (
    <button
      type="button"
      aria-label={action.label}
      aria-busy={action.isLoading === true}
      disabled={action.isDisabled || action.isLoading === true}
      onClick={() => {
        onTrigger(action);
      }}
      className={baseIconClasses}
    >
      {action.isLoading === true ? (
        <Spinner size="sm" />
      ) : (
        <Icon aria-hidden="true" className="size-4" />
      )}
    </button>
  );

  return (
    <ActionTooltip content={tooltipText} isDescription={isDescription}>
      {iconButton}
    </ActionTooltip>
  );
}

/**
 * Standardized row-item actions ported from `device-service`:
 * - 100% visible (no hover-only `opacity-60` fade), end-aligned, `gap-1.5`.
 * - Up to `maxInline` bordered `IconButton`s with `ActionTooltip`; when more
 *   actions exist, secondary and destructive items collapse into a Radix
 *   `DropdownMenu` (`...`) with destructive items separated at the bottom.
 * - Built-in `ConfirmDialog` state (placed outside `DropdownMenu.Portal` so
 *   closing the menu never unmounts the dialog) with async `Promise` support.
 * - Built-in CASL permission & status gating (`hide` vs `disable` with reason).
 */
export function RowActions({
  actions,
  maxInline = 2,
  moreLabel,
  showEmptyPlaceholder = true,
}: RowActionsProps) {
  const { t } = useTranslation('common');
  const ability = useAbility();
  const [confirmingItem, setConfirmingItem] = useState<ResolvedRowAction | null>(null);
  const [isConfirmPending, setIsConfirmPending] = useState(false);

  const visibleActions: ResolvedRowAction[] = [];

  for (const item of actions) {
    if (item.hidden === true) continue;

    let permissionBlocked = false;
    if (item.permission !== undefined) {
      const target = item.permission.this ?? item.permission.a;
      const isAllowed =
        target === undefined
          ? false
          : ability.can(item.permission.I, target, item.permission.field);
      if (!isAllowed) {
        if ((item.permission.mode ?? 'hide') === 'hide') {
          continue;
        }
        permissionBlocked = true;
      }
    }

    const isDisabled = item.disabled === true || permissionBlocked;
    const resolvedReason =
      item.disabledReason ?? (permissionBlocked ? item.permission?.reason : undefined);

    visibleActions.push({
      ...item,
      isDisabled,
      resolvedReason,
    });
  }

  if (visibleActions.length === 0) {
    return showEmptyPlaceholder ? (
      <div className="flex justify-end">
        <EmptyCell />
      </div>
    ) : null;
  }

  const forcedInline = visibleActions.filter((item) => item.placement === 'inline');
  const forcedMenu = visibleActions.filter((item) => item.placement === 'menu');
  const autoItems = visibleActions.filter(
    (item) => item.placement === undefined || item.placement === 'auto',
  );

  let inlineItems: ResolvedRowAction[];
  let menuItems: ResolvedRowAction[];

  if (forcedMenu.length === 0 && forcedInline.length + autoItems.length <= maxInline) {
    inlineItems = [...forcedInline, ...autoItems];
    menuItems = [];
  } else {
    // Reserve one slot for the `...` button so the cell width stays compact.
    const inlineBudget = Math.max(0, maxInline - 1 - forcedInline.length);
    inlineItems = [...forcedInline, ...autoItems.slice(0, inlineBudget)];
    menuItems = [...autoItems.slice(inlineBudget), ...forcedMenu];
  }

  const regularMenuItems = menuItems.filter((item) => item.tone !== 'danger');
  const dangerMenuItems = menuItems.filter((item) => item.tone === 'danger');

  function executeAction(item: ResolvedRowAction): void {
    if (item.isDisabled) return;
    if (item.confirm !== undefined) {
      setConfirmingItem(item);
      return;
    }
    if (item.externalHref !== undefined) {
      window.open(item.externalHref, '_blank', 'noopener,noreferrer');
      return;
    }
    if (item.onClick !== undefined) {
      void Promise.resolve(item.onClick()).catch(() => undefined);
    }
  }

  async function handleConfirm(): Promise<void> {
    if (confirmingItem === null) return;
    if (confirmingItem.onClick === undefined) {
      setConfirmingItem(null);
      return;
    }
    setIsConfirmPending(true);
    try {
      await confirmingItem.onClick();
      setConfirmingItem(null);
    } catch {
      // Keep the dialog open or let the caller's onError handler report the failure.
      setConfirmingItem(null);
    } finally {
      setIsConfirmPending(false);
    }
  }

  function renderMenuItem(item: ResolvedRowAction): ReactNode {
    const Icon = item.icon;
    const isDanger = item.tone === 'danger';
    const itemClasses = cn(
      'rounded-inner flex w-full cursor-pointer items-start gap-2 px-2.5 py-1.5 text-left outline-none transition-colors',
      'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-55',
      isDanger
        ? 'text-destructive data-[highlighted]:bg-destructive-light'
        : 'text-foreground data-[highlighted]:bg-muted',
      FOCUS_RING_INSET,
    );

    if (item.to !== undefined && !item.isDisabled && item.confirm === undefined) {
      return (
        <DropdownMenu.Item key={item.key} asChild className={cn(itemClasses, CONTROL_HEIGHT.sm)}>
          <Link to={item.to} replace={item.replace === true}>
            <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span className="text-body truncate">{item.label}</span>
          </Link>
        </DropdownMenu.Item>
      );
    }

    if (item.externalHref !== undefined && !item.isDisabled && item.confirm === undefined) {
      return (
        <DropdownMenu.Item key={item.key} asChild className={cn(itemClasses, CONTROL_HEIGHT.sm)}>
          <a href={item.externalHref} target="_blank" rel="noreferrer">
            <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span className="text-body truncate">{item.label}</span>
          </a>
        </DropdownMenu.Item>
      );
    }

    return (
      <DropdownMenu.Item
        key={item.key}
        disabled={item.isDisabled}
        onSelect={() => {
          executeAction(item);
        }}
        className={itemClasses}
      >
        <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="text-body truncate">{item.label}</div>
          {item.isDisabled && item.resolvedReason !== undefined ? (
            <div className="text-muted-foreground text-caption whitespace-normal">
              {item.resolvedReason}
            </div>
          ) : null}
        </div>
      </DropdownMenu.Item>
    );
  }

  const resolvedMoreLabel = moreLabel ?? t('table.moreActions');

  return (
    <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
      {inlineItems.map((item) => (
        <InlineActionControl key={item.key} action={item} onTrigger={executeAction} />
      ))}

      {menuItems.length > 0 ? (
        <DropdownMenu.Root modal={false}>
          <DropdownMenu.Trigger
            type="button"
            title={resolvedMoreLabel}
            aria-label={resolvedMoreLabel}
            className={cn(
              'border-border-strong bg-card text-foreground-secondary hover:bg-muted hover:text-foreground rounded-control inline-flex shrink-0 cursor-pointer items-center justify-center border transition-colors',
              CONTROL_SIZE.sm,
              FOCUS_RING,
            )}
          >
            <MoreHorizontal aria-hidden="true" className="size-4" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={4}
              collisionPadding={8}
              className="bg-card border-border rounded-surface shadow-overlay z-50 min-w-48 max-w-72 border p-1"
            >
              {regularMenuItems.map((item) => renderMenuItem(item))}
              {regularMenuItems.length > 0 && dangerMenuItems.length > 0 ? (
                <DropdownMenu.Separator className="bg-border my-1 h-px" />
              ) : null}
              {dangerMenuItems.map((item) => renderMenuItem(item))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      ) : null}

      {confirmingItem?.confirm === undefined ? null : (
        <ConfirmDialog
          title={confirmingItem.confirm.title}
          message={confirmingItem.confirm.message}
          confirmLabel={confirmingItem.confirm.confirmLabel ?? confirmingItem.label}
          cancelLabel={confirmingItem.confirm.cancelLabel ?? t('table.cancel')}
          closeLabel={t('table.close')}
          tone={
            confirmingItem.confirm.tone ?? (confirmingItem.tone === 'danger' ? 'danger' : 'default')
          }
          isPending={isConfirmPending || confirmingItem.isLoading === true}
          onConfirm={() => {
            void handleConfirm();
          }}
          onCancel={() => {
            if (!isConfirmPending) setConfirmingItem(null);
          }}
        />
      )}
    </div>
  );
}

export interface ConfirmActionButtonProps {
  label: string;
  icon?: LucideIcon | undefined;
  /** Icon-only square control when true (`size-8` / `size-9`). */
  isIconOnly?: boolean | undefined;
  variant?: ButtonVariant | undefined;
  size?: ButtonSize | undefined;
  disabled?: boolean | undefined;
  disabledReason?: string | undefined;
  isLoading?: boolean | undefined;
  confirm: RowActionConfirm;
  onConfirm: () => unknown;
  className?: string | undefined;
}

/**
 * Standalone confirmation button for card items, image tiles, and batch bars
 * outside table rows — guarantees destructive actions never fire unconfirmed.
 */
export function ConfirmActionButton({
  label,
  icon: Icon,
  isIconOnly = false,
  variant = 'outline',
  size = 'sm',
  disabled = false,
  disabledReason,
  isLoading = false,
  confirm,
  onConfirm,
  className,
}: ConfirmActionButtonProps) {
  const { t } = useTranslation('common');
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);

  async function handleConfirm(): Promise<void> {
    setIsPending(true);
    try {
      await onConfirm();
      setIsOpen(false);
    } catch {
      setIsOpen(false);
    } finally {
      setIsPending(false);
    }
  }

  const tooltipContent = disabled && disabledReason !== undefined ? disabledReason : label;
  const isDescription = disabled && disabledReason !== undefined;

  const buttonNode = (
    <Button
      variant={variant}
      size={size}
      isIcon={isIconOnly}
      aria-label={isIconOnly ? label : undefined}
      disabled={disabled}
      isLoading={isLoading}
      className={className}
      onClick={(event) => {
        event.stopPropagation();
        setIsOpen(true);
      }}
    >
      {Icon !== undefined && !isLoading ? <Icon aria-hidden="true" className="size-4" /> : null}
      {isIconOnly ? null : label}
    </Button>
  );

  return (
    <>
      {isIconOnly || isDescription ? (
        <ActionTooltip content={tooltipContent} isDescription={isDescription}>
          {buttonNode}
        </ActionTooltip>
      ) : (
        buttonNode
      )}

      {isOpen ? (
        <ConfirmDialog
          title={confirm.title}
          message={confirm.message}
          confirmLabel={confirm.confirmLabel ?? label}
          cancelLabel={confirm.cancelLabel ?? t('table.cancel')}
          closeLabel={t('table.close')}
          tone={confirm.tone ?? (variant === 'destructive' ? 'danger' : 'default')}
          isPending={isPending || isLoading}
          onConfirm={() => {
            void handleConfirm();
          }}
          onCancel={() => {
            if (!isPending) setIsOpen(false);
          }}
        />
      ) : null}
    </>
  );
}
