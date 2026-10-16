import { Minus, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface QuantityStepperProps {
  quantity: number;
  maxStock: number;
  onChange: (qty: number) => void;
}

export function QuantityStepper({ quantity, maxStock, onChange }: QuantityStepperProps) {
  const { t } = useTranslation('product');
  const isOutOfStock = maxStock <= 0;

  const handleDecrement = () => {
    if (!isOutOfStock && quantity > 1) {
      onChange(quantity - 1);
    }
  };

  const handleIncrement = () => {
    if (!isOutOfStock && quantity < maxStock) {
      onChange(quantity + 1);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isOutOfStock) return;
    const parsed = parseInt(e.target.value, 10);
    if (!isNaN(parsed) && parsed >= 1 && parsed <= maxStock) {
      onChange(parsed);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-4">
      <span className="text-foreground text-body font-medium">{t('purchase.quantityLabel')}</span>
      <div className="border-border bg-card rounded-surface flex items-center border">
        <button
          type="button"
          onClick={handleDecrement}
          disabled={isOutOfStock || quantity <= 1}
          className="text-muted-foreground hover:text-foreground disabled:hover:text-muted-foreground flex size-9 items-center justify-center transition-colors disabled:opacity-30"
          aria-label="Giảm số lượng"
        >
          <Minus className="size-3.5" />
        </button>
        <input
          type="text"
          value={isOutOfStock ? 0 : quantity}
          onChange={handleChange}
          disabled={isOutOfStock}
          className="border-border text-foreground text-body h-9 w-12 border-x bg-transparent text-center font-semibold outline-none disabled:opacity-50"
        />
        <button
          type="button"
          onClick={handleIncrement}
          disabled={isOutOfStock || quantity >= maxStock}
          className="text-muted-foreground hover:text-foreground disabled:hover:text-muted-foreground flex size-9 items-center justify-center transition-colors disabled:opacity-30"
          aria-label="Tăng số lượng"
        >
          <Plus className="size-3.5" />
        </button>
      </div>

      <span
        className={`text-label ${isOutOfStock ? 'text-destructive font-semibold' : 'text-muted-foreground'}`}
      >
        {isOutOfStock
          ? t('purchase.outOfStock')
          : t('purchase.stockRemaining', { count: maxStock })}
      </span>
    </div>
  );
}
