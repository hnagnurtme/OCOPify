import { Award, QrCode, ShieldCheck, Sprout } from 'lucide-react';
import { useState } from 'react';

import { cn } from '@/lib/utils';

export interface CertificationFilterProps {
  onSelectionChange?: (selected: string[]) => void;
}

const CERT_OPTIONS = [
  {
    id: 'qr',
    label: 'Truy xuất nguồn gốc QR vườn trồng',
    icon: QrCode,
  },
  {
    id: 'vietgap',
    label: 'VietGAP / GlobalGAP',
    icon: ShieldCheck,
  },
  {
    id: 'organic',
    label: 'Chứng nhận Hữu cơ (Organic)',
    icon: Sprout,
  },
  {
    id: 'pgi',
    label: 'Chỉ dẫn địa lý quốc gia (PGI)',
    icon: Award,
  },
];

export function CertificationFilter({ onSelectionChange }: CertificationFilterProps) {
  const [selected, setSelected] = useState<string[]>([]);

  const toggle = (id: string) => {
    const next = selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id];
    setSelected(next);
    onSelectionChange?.(next);
  };

  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-body text-foreground font-bold">Tiêu Chuẩn Nông Sản</h3>

      <div className="flex flex-col gap-1.5">
        {CERT_OPTIONS.map((item) => {
          const isChecked = selected.includes(item.id);
          const Icon = item.icon;

          return (
            <label
              key={item.id}
              className={cn(
                'rounded-control hover:bg-muted/60 text-caption flex cursor-pointer select-none items-center gap-2.5 p-2 transition-colors',
                isChecked && 'bg-primary/5 text-primary font-semibold',
              )}
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => {
                  toggle(item.id);
                }}
                className="border-border text-primary focus:ring-primary rounded-inner size-4 cursor-pointer"
              />
              <Icon className="text-primary size-4 shrink-0" />
              <span>{item.label}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
