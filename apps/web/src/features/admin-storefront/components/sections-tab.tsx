import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useDeleteHomeSection,
  useHomeSections,
  usePublishHomeSection,
  useReorderHomeSections,
  useUnpublishHomeSection,
} from '@/features/admin-storefront/api/use-home-sections';
import type { AdminHomeSection } from '@/features/admin-storefront/types';
import { OpsDataTable, OpsTableToolbar, resolveTableState } from '@/shared/components';
import { Alert, Button, ConfirmDialog, EmptyState, ErrorState, Stack, useToast } from '@/shared/ui';

import { SectionFormDialog } from './section-form-dialog';
import { buildSectionColumns, type SectionAction, type SectionRow } from './section-table-columns';
import { TabHeading } from './tab-heading';

type ConfirmAction = Exclude<SectionAction, 'edit'>;

interface PendingConfirm {
  section: AdminHomeSection;
  action: ConfirmAction;
}

/** `undefined`: closed; `null`: adding; a section: editing. */
type FormTarget = AdminHomeSection | null | undefined;

/**
 * "Phân khu Nổi bật" (`449:23138`, Q39): the blocks the home page renders under
 * its fixed sections, in this order.
 *
 * Hide, show and delete each go through one `ConfirmDialog` owned here
 * (`449:25218` / `449:26899` — the two hide variants are the same dialog —
 * `449:27511`, `449:27205`). A refusal is printed in an `Alert` that stays
 * until the next action, as on the banner tab (DR-0018 decision 9).
 */
export function SectionsTab() {
  const { t } = useTranslation('adminStorefront');
  const { showToast } = useToast();
  const sections = useHomeSections();
  const publish = usePublishHomeSection();
  const unpublish = useUnpublishHomeSection();
  const remove = useDeleteHomeSection();
  const reorder = useReorderHomeSections();

  const [formTarget, setFormTarget] = useState<FormTarget>(undefined);
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);
  const [refusal, setRefusal] = useState<{ name: string; detail: string } | null>(null);

  const isMutating = publish.isPending || unpublish.isPending || remove.isPending;
  const list = sections.data ?? [];
  const rows: SectionRow[] = list.map((section, index) => ({ ...section, index }));

  function onAction(section: AdminHomeSection, action: SectionAction): void {
    setRefusal(null);
    if (action === 'edit') setFormTarget(section);
    else setConfirm({ section, action });
  }

  function onMove(section: AdminHomeSection, direction: -1 | 1): void {
    setRefusal(null);
    const ids = list.map((item) => item.id);
    const from = ids.indexOf(section.id);
    const to = from + direction;
    const neighbour = ids[to];
    if (from < 0 || neighbour === undefined) return;
    ids[to] = section.id;
    ids[from] = neighbour;
    reorder.mutate(ids, {
      onError: (error) => {
        setRefusal({ name: section.title, detail: error.message });
      },
    });
  }

  function onConfirm(): void {
    if (confirm === null) return;
    const { section, action } = confirm;
    const mutation = action === 'hide' ? unpublish : action === 'show' ? publish : remove;
    mutation.mutate(
      { id: section.id },
      {
        onSuccess: () => {
          setConfirm(null);
          showToast({ type: 'success', message: t(`sections.toast.${action}`) });
        },
        onError: (error) => {
          setConfirm(null);
          setRefusal({ name: section.title, detail: error.message });
        },
      },
    );
  }

  const resolvedState = resolveTableState({
    query: sections,
    hasData: sections.data !== undefined,
    rowCount: rows.length,
    hasFilters: false,
  });

  const columns = buildSectionColumns({
    t,
    count: rows.length,
    isReordering: reorder.isPending,
    onMove,
    onAction,
  });

  return (
    <Stack gap="normal">
      <TabHeading
        title={t('sections.title')}
        description={t('sections.description')}
        action={
          <Button
            onClick={() => {
              setRefusal(null);
              setFormTarget(null);
            }}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t('sections.add')}
          </Button>
        }
      />

      {refusal === null ? null : (
        <Alert tone="danger" title={t('sections.refusal', { name: refusal.name })}>
          {refusal.detail}
        </Alert>
      )}

      <OpsDataTable
        tableId="admin-home-sections"
        caption={t('sections.caption')}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        state={resolvedState.state}
        isRefetchError={resolvedState.isRefetchError}
        onRetry={() => {
          void sections.refetch();
        }}
        pageSize={4}
        isRowDimmed={(row) => !row.isPublished}
        toolbar={(columnsControl) => (
          <OpsTableToolbar
            columnsControl={columnsControl}
            onReload={() => {
              void sections.refetch();
            }}
            isReloading={sections.isFetching}
          />
        )}
        emptyState={
          <EmptyState
            isInline
            title={t('sections.empty.title')}
            description={t('sections.empty.description')}
          />
        }
        errorState={
          <ErrorState
            isInline
            title={t('sections.loadFailed')}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  void sections.refetch();
                }}
              >
                {t('common.retry')}
              </Button>
            }
          />
        }
      />

      {formTarget === undefined ? null : (
        <SectionFormDialog
          section={formTarget ?? undefined}
          onClose={() => {
            setFormTarget(undefined);
          }}
          onSaved={(message) => {
            setFormTarget(undefined);
            showToast({ type: 'success', message });
          }}
        />
      )}

      {confirm === null ? null : (
        <ConfirmDialog
          title={t(`sections.confirm.${confirm.action}.title`)}
          message={t(`sections.confirm.${confirm.action}.message`, { name: confirm.section.title })}
          confirmLabel={t(`sections.confirm.${confirm.action}.confirm`)}
          cancelLabel={t('common.cancel')}
          closeLabel={t('common.close')}
          tone={confirm.action === 'delete' ? 'danger' : 'default'}
          isPending={isMutating}
          onConfirm={onConfirm}
          onCancel={() => {
            setConfirm(null);
          }}
        />
      )}
    </Stack>
  );
}
