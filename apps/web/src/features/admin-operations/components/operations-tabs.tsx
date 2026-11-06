import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { Tabs } from '@/shared/ui';

/** Each tab is a route of its own, so a link reproduces the view (rule 04 §C3). */
const TAB_PATHS = {
  cancellation: '/admin/operations',
  certifications: '/admin/operations/certifications',
} as const;

export type OperationsTab = keyof typeof TAB_PATHS;

function isOperationsTab(value: string): value is OperationsTab {
  return value in TAB_PATHS;
}

export interface OperationsTabsProps {
  value: OperationsTab;
  children: ReactNode;
}

/**
 * The way in to the certification monitor. Figma draws no entry to it and the
 * sidebar leaves it out (DR-0041), so DR-0042 Lệch #18 puts two tabs on top of
 * both pages: "Tỷ lệ huỷ đơn" and "Chứng nhận hết hạn".
 */
export function OperationsTabs({ value, children }: OperationsTabsProps) {
  const { t } = useTranslation('adminOperations');
  const navigate = useNavigate();

  return (
    <Tabs
      label={t('tabs.label')}
      value={value}
      options={[
        { value: 'cancellation', label: t('tabs.cancellation') },
        { value: 'certifications', label: t('tabs.certifications') },
      ]}
      onValueChange={(next) => {
        if (isOperationsTab(next) && next !== value) void navigate(TAB_PATHS[next]);
      }}
    >
      {children}
    </Tabs>
  );
}
