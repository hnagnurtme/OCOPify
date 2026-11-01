import type { TFunction } from 'i18next';

import type { AdminHomeSection } from '@/features/admin-storefront/types';
import { ActionsCell, Badge, Button, TextCell, type DataTableColumn } from '@/shared/ui';

import { SectionOrderControl } from './section-order-control';

export type SectionAction = 'edit' | 'hide' | 'show' | 'delete';

/** A section with its 0-based place in the list, which the arrows read. */
export type SectionRow = AdminHomeSection & { index: number };

export interface SectionColumnsOptions {
  t: TFunction<'adminStorefront'>;
  /** Every row, in order: the arrows need to know the neighbours. */
  count: number;
  isReordering: boolean;
  onMove: (section: AdminHomeSection, direction: -1 | 1) => void;
  onAction: (section: AdminHomeSection, action: SectionAction) => void;
}

/**
 * The six columns of `449:23138`, in Figma's order. "Số lượng SP" counts in the
 * unit of the display type — a brand block does not count products (DR-0042
 * deviation #35) — and a carousel also says how many it has picked.
 */
export function buildSectionColumns(options: SectionColumnsOptions): DataTableColumn<SectionRow>[] {
  const { t, count, isReordering, onMove, onAction } = options;

  return [
    {
      id: 'title',
      header: t('sections.columns.title'),
      kind: 'identity',
      hideable: false,
      cell: (row) => <TextCell value={row.title} />,
    },
    {
      id: 'displayType',
      header: t('sections.columns.displayType'),
      cell: (row) => <TextCell value={t(`sections.displayType.${row.displayType}`)} />,
    },
    {
      id: 'maxItems',
      header: t('sections.columns.maxItems'),
      priority: 2,
      cell: (row) => (
        <TextCell
          value={t(`sections.maxItems.${row.displayType}`, { count: row.maxItems })}
          secondary={
            row.displayType === 'CAROUSEL'
              ? t('sections.pickedCount', { count: row.products.length })
              : undefined
          }
        />
      ),
    },
    {
      id: 'order',
      header: t('sections.columns.order'),
      hideable: false,
      cell: (row) => {
        const { index } = row;
        return (
          <SectionOrderControl
            position={index + 1}
            name={row.title}
            isFirst={index === 0}
            isLast={index === count - 1}
            isDisabled={isReordering}
            onMoveUp={() => {
              onMove(row, -1);
            }}
            onMoveDown={() => {
              onMove(row, 1);
            }}
          />
        );
      },
    },
    {
      id: 'status',
      header: t('sections.columns.status'),
      kind: 'status',
      cell: (row) => (
        <Badge tone={row.isPublished ? 'success' : 'neutral'}>
          {row.isPublished ? t('sections.status.shown') : t('sections.status.hidden')}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: t('sections.columns.actions'),
      kind: 'actions',
      hideable: false,
      cell: (row) => (
        <ActionsCell>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              onAction(row, 'edit');
            }}
          >
            {t('sections.actions.edit')}
          </Button>
          <Button
            size="sm"
            variant={row.isPublished ? 'subtle' : 'primary'}
            onClick={() => {
              onAction(row, row.isPublished ? 'hide' : 'show');
            }}
          >
            {row.isPublished ? t('sections.actions.hide') : t('sections.actions.show')}
          </Button>
          <Button
            size="sm"
            variant="destructive"
            onClick={() => {
              onAction(row, 'delete');
            }}
          >
            {t('sections.actions.delete')}
          </Button>
        </ActionsCell>
      ),
    },
  ];
}
