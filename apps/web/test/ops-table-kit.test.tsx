import { AbilityBuilder, createMongoAbility, subject } from '@casl/ability';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Check, Eye, Pencil, Trash2 } from 'lucide-react';
import {
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppAbility } from '@repo/shared-types';

import { AbilityContext } from '@/lib/auth';
import {
  ConfirmActionButton,
  OpsDataTable,
  OpsPagination,
  OpsStatusBadge,
  OpsTableToolbar,
  RowActions,
  resolveTableState,
  tableStateOf,
  type OpsTableColumn,
} from '@/shared/components';
import { useTableUrlState } from '@/shared/hooks';

interface DemoRow {
  id: string;
  name: string;
  sku: string;
  status: 'ACTIVE' | 'PAUSED';
  vendorId: string;
}

const DEMO_ROWS: readonly DemoRow[] = [
  {
    id: 'row-1',
    name: 'Trà Shan Tuyết Cổ Thụ',
    sku: 'OCOP-001',
    status: 'ACTIVE',
    vendorId: 'v-1',
  },
  {
    id: 'row-2',
    name: 'Mật Ong Bạc Hà Hà Giang',
    sku: 'OCOP-002',
    status: 'PAUSED',
    vendorId: 'v-2',
  },
];

const DEMO_COLUMNS: readonly OpsTableColumn<DemoRow>[] = [
  {
    id: 'name',
    header: 'Sản phẩm',
    kind: 'identity',
    sortable: true,
    cell: (row) => row.name,
  },
  {
    id: 'sku',
    header: 'Mã SKU',
    kind: 'code',
    cell: (row) => row.sku,
  },
  {
    id: 'status',
    header: 'Trạng thái',
    kind: 'status',
    cell: (row) => (
      <OpsStatusBadge
        tone={row.status === 'ACTIVE' ? 'success' : 'neutral'}
        label={row.status === 'ACTIVE' ? 'Đang bán' : 'Tạm dừng'}
      />
    ),
  },
  {
    id: 'actions',
    header: '',
    kind: 'actions',
    cell: (row) => (
      <RowActions
        actions={[{ key: 'view', label: `Xem ${row.name}`, icon: Eye, to: `/products/${row.id}` }]}
      />
    ),
  },
];

interface MockMenuContextValue {
  isOpen: boolean;
  setOpen: (next: boolean) => void;
}

// jsdom 26 has no layout engine, causing `@radix-ui/react-popper` / `@floating-ui/dom`
// to stall React 19's `act()` flush for ~15–45s under parallel worker load.
// This lightweight primitive double exercises `RowActions` and `ColumnVisibilityMenu`
// menu state, portals, item selection, and disabled gating deterministically in < 15ms.
vi.mock('@radix-ui/react-dropdown-menu', () => {
  const MenuContext = createContext<MockMenuContextValue>(null!);

  function Root({ children }: { children?: ReactNode; modal?: boolean }) {
    const [isOpen, setOpen] = useState(false);
    return <MenuContext.Provider value={{ isOpen, setOpen }}>{children}</MenuContext.Provider>;
  }

  function Trigger({
    children,
    asChild,
    onClick,
    className,
    disabled,
    id,
    title,
    'aria-label': ariaLabel,
    'aria-describedby': ariaDescribedBy,
  }: ButtonHTMLAttributes<HTMLButtonElement> & { asChild?: boolean }) {
    const { isOpen, setOpen } = useContext(MenuContext);
    if (asChild === true && isValidElement<ButtonHTMLAttributes<HTMLButtonElement>>(children)) {
      return cloneElement(children, {
        'aria-expanded': isOpen,
        onClick: (event) => {
          children.props.onClick?.(event);
          onClick?.(event);
          setOpen(!isOpen);
        },
      });
    }
    return (
      <button
        type="button"
        id={id}
        title={title}
        className={className}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-expanded={isOpen}
        onClick={(event) => {
          onClick?.(event);
          setOpen(!isOpen);
        }}
      >
        {children}
      </button>
    );
  }

  function Portal({ children }: { children?: ReactNode }) {
    return typeof document === 'undefined' ? null : createPortal(children, document.body);
  }

  function Content({ children, className }: HTMLAttributes<HTMLDivElement>) {
    const { isOpen } = useContext(MenuContext);
    if (!isOpen) return null;
    return (
      <div role="menu" className={className}>
        {children}
      </div>
    );
  }

  function Item({
    children,
    disabled,
    onSelect,
    onClick,
    className,
  }: ButtonHTMLAttributes<HTMLButtonElement> & {
    onSelect?: (event: Event) => void;
  }) {
    const { setOpen } = useContext(MenuContext);
    return (
      <button
        type="button"
        role="menuitem"
        className={className}
        disabled={disabled === true}
        aria-disabled={disabled === true ? 'true' : undefined}
        onClick={(event) => {
          onClick?.(event);
          if (disabled === true) return;
          const selectEvent = new Event('select', { cancelable: true });
          onSelect?.(selectEvent);
          if (!selectEvent.defaultPrevented) {
            setOpen(false);
          }
        }}
      >
        {children}
      </button>
    );
  }

  function CheckboxItem({
    children,
    checked,
    onCheckedChange,
    onSelect,
    onClick,
    ...props
  }: ButtonHTMLAttributes<HTMLButtonElement> & {
    checked?: boolean;
    onCheckedChange?: (checked: boolean) => void;
    onSelect?: (event: Event) => void;
  }) {
    const { setOpen } = useContext(MenuContext);
    return (
      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={checked === true ? 'true' : 'false'}
        onClick={(event) => {
          onClick?.(event);
          const selectEvent = new Event('select', { cancelable: true });
          onSelect?.(selectEvent);
          onCheckedChange?.(!(checked === true));
          if (!selectEvent.defaultPrevented) {
            setOpen(false);
          }
        }}
        {...props}
      >
        {children}
      </button>
    );
  }

  function ItemIndicator({ children }: { children?: ReactNode }) {
    return <span>{children}</span>;
  }

  function Separator(props: HTMLAttributes<HTMLDivElement>) {
    return <div role="separator" {...props} />;
  }

  return { Root, Trigger, Portal, Content, Item, CheckboxItem, ItemIndicator, Separator };
});

function makeAbility(configure: (builder: AbilityBuilder<AppAbility>) => void): AppAbility {
  const builder = new AbilityBuilder<AppAbility>(createMongoAbility);
  configure(builder);
  return builder.build();
}

describe('table-state helpers', () => {
  it('resolves all six states and preserves rows on stale-refetch failure', () => {
    expect(
      resolveTableState({
        query: { isPending: true, isFetching: true, isError: false },
        hasData: false,
        rowCount: 0,
        hasFilters: false,
      }),
    ).toEqual({ state: 'loading', isRefetchError: false });

    expect(
      resolveTableState({
        query: { isPending: false, isFetching: false, isError: true },
        hasData: false,
        rowCount: 0,
        hasFilters: false,
      }),
    ).toEqual({ state: 'error', isRefetchError: false });

    expect(
      resolveTableState({
        query: { isPending: false, isFetching: false, isError: true },
        hasData: true,
        rowCount: 2,
        hasFilters: false,
      }),
    ).toEqual({ state: 'ready', isRefetchError: true });

    expect(
      resolveTableState({
        query: { isPending: false, isFetching: true, isError: false },
        hasData: true,
        rowCount: 2,
        hasFilters: false,
      }),
    ).toEqual({ state: 'reloading', isRefetchError: false });

    expect(
      resolveTableState({
        query: { isPending: false, isFetching: false, isError: false },
        hasData: true,
        rowCount: 0,
        hasFilters: true,
      }),
    ).toEqual({ state: 'no-results', isRefetchError: false });

    expect(tableStateOf({ isPending: false, isFetching: false, isError: false }, 0, false)).toBe(
      'empty',
    );
  });
});

describe('OpsDataTable', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders unified cardHeader, sticky right actions column, highlighted row, and column visibility persistence', () => {
    const onSortChange = vi.fn();
    window.localStorage.setItem(
      'table-hidden-columns:demo-products',
      JSON.stringify(['sku', 'name', 'actions']),
    );

    render(
      <MemoryRouter>
        <OpsDataTable
          tableId="demo-products"
          caption="Danh sách sản phẩm demo"
          cardHeader={{ title: 'Danh mục OCOP', subtitle: '2 mặt hàng' }}
          columns={DEMO_COLUMNS}
          rows={DEMO_ROWS}
          rowKey={(row) => row.id}
          state="ready"
          highlightedRowId="row-2"
          sort={{ field: 'name', direction: 'asc' }}
          onSortChange={onSortChange}
          toolbar={(columnsControl) => <OpsTableToolbar columnsControl={columnsControl} />}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Danh mục OCOP')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cột hiển thị' })).toBeInTheDocument();
    const table = screen.getByRole('table');
    expect(table).toHaveAttribute('aria-busy', 'false');

    // SKU is hidden via localStorage; identity ('name') & 'actions' refuse to hide!
    expect(screen.queryByText('OCOP-001')).toBeNull();
    expect(screen.getByText('Trà Shan Tuyết Cổ Thụ')).toBeInTheDocument();

    const headers = within(table).getAllByRole('columnheader');
    expect(headers[0]).toHaveAttribute('aria-sort', 'ascending');
    expect(headers[1]).not.toHaveAttribute('aria-sort');
    expect(headers[2]?.className).toContain('md:sticky');
    expect(headers[2]?.className).toContain('md:right-0');

    fireEvent.click(within(headers[0]!).getByRole('button'));
    expect(onSortChange).toHaveBeenCalledWith({ field: 'name', direction: 'desc' });

    const selectedRow = document.querySelector('tr[data-row-id="row-2"]');
    expect(selectedRow).toHaveAttribute('data-selected', 'true');
    expect(selectedRow?.className).toContain('bg-selected');
  });

  it('guarantees a non-blank error state with retry even when errorState prop is omitted', () => {
    const onRetry = vi.fn();

    render(
      <MemoryRouter>
        <OpsDataTable
          caption="Bảng lỗi"
          columns={DEMO_COLUMNS}
          rows={[]}
          rowKey={(row) => row.id}
          state="error"
          onRetry={onRetry}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Không tải được dữ liệu')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('keeps rows visible and shows a warning banner when isRefetchError is true', () => {
    const onRetry = vi.fn();

    render(
      <MemoryRouter>
        <OpsDataTable
          caption="Bảng làm mới lỗi"
          columns={DEMO_COLUMNS}
          rows={DEMO_ROWS}
          rowKey={(row) => row.id}
          state="ready"
          isRefetchError
          onRetry={onRetry}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Trà Shan Tuyết Cổ Thụ')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa cập nhật được dữ liệu mới nhất');
  });
});

describe('RowActions & ConfirmActionButton', () => {
  afterEach(() => {
    cleanup();
  });

  it('shows disabledReason in a portal tooltip on hover and dismisses on Escape', async () => {
    render(
      <MemoryRouter>
        <RowActions
          actions={[
            {
              key: 'delete',
              label: 'Xoá mã giảm giá',
              icon: Trash2,
              tone: 'danger',
              disabled: true,
              disabledReason: 'Không thể xoá mã đã có lượt sử dụng',
              onClick: vi.fn(),
            },
          ]}
        />
      </MemoryRouter>,
    );

    const button = screen.getByRole('button', { name: 'Xoá mã giảm giá' });
    expect(button).toBeDisabled();

    fireEvent.mouseEnter(button.parentElement!);

    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent('Không thể xoá mã đã có lượt sử dụng');
    expect(button).toHaveAttribute('aria-describedby', tooltip.id);

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('tooltip')).toBeNull();
    });
  });

  it('collapses > maxInline actions into the ... overflow menu and runs ConfirmDialog for destructive items', async () => {
    let resolveDelete: (() => void) | undefined;
    const onDelete = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveDelete = resolve;
        }),
    );

    render(
      <MemoryRouter>
        <RowActions
          maxInline={2}
          actions={[
            { key: 'view', label: 'Xem chi tiết', icon: Eye, to: '/items/1' },
            { key: 'edit', label: 'Chỉnh sửa', icon: Pencil, onClick: vi.fn() },
            {
              key: 'delete',
              label: 'Xoá vĩnh viễn',
              icon: Trash2,
              tone: 'danger',
              confirm: {
                title: 'Xoá mục này?',
                message: 'Thao tác này không thể hoàn tác.',
              },
              onClick: onDelete,
            },
          ]}
        />
      </MemoryRouter>,
    );

    // 1 inline slot + 1 `...` trigger so cell stays compact at maxInline=2
    expect(screen.getByRole('link', { name: 'Xem chi tiết' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thao tác khác' }));

    const deleteMenuItem = screen.getByText('Xoá vĩnh viễn');
    fireEvent.click(deleteMenuItem); // ConfirmDialog stays mounted after DropdownMenu closes
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Xoá mục này?')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Xoá vĩnh viễn' }));
    expect(onDelete).toHaveBeenCalledTimes(1);

    resolveDelete?.();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('enforces CASL subject() permissions for both hide and disable modes', () => {
    const ability = makeAbility(({ can }) => {
      can('update', 'Product', { vendorId: 'v-owned' });
    });

    const foreignProduct = subject('Product', {
      id: 'p-2',
      vendorId: 'v-other',
      isPublished: true,
    });

    const { rerender } = render(
      <MemoryRouter>
        <AbilityContext.Provider value={ability}>
          <RowActions
            actions={[
              {
                key: 'approve',
                label: 'Cập nhật',
                icon: Check,
                permission: { I: 'update', this: foreignProduct, mode: 'hide' },
                onClick: vi.fn(),
              },
            ]}
          />
        </AbilityContext.Provider>
      </MemoryRouter>,
    );

    expect(screen.queryByRole('button', { name: 'Cập nhật' })).toBeNull();
    expect(screen.getByText('—')).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <AbilityContext.Provider value={ability}>
          <RowActions
            actions={[
              {
                key: 'approve',
                label: 'Cập nhật',
                icon: Check,
                permission: {
                  I: 'update',
                  this: foreignProduct,
                  mode: 'disable',
                  reason: 'Chỉ chủ sở hữu mới được sửa',
                },
                onClick: vi.fn(),
              },
            ]}
          />
        </AbilityContext.Provider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: 'Cập nhật' })).toBeDisabled();
  });

  it('ConfirmActionButton gates standalone destructive buttons behind ConfirmDialog', async () => {
    const onConfirm = vi.fn();

    render(
      <ConfirmActionButton
        label="Gỡ bán hàng loạt"
        variant="destructive"
        confirm={{
          title: 'Gỡ bán 3 sản phẩm?',
          message: 'Sản phẩm sẽ tạm ẩn khỏi gian hàng.',
        }}
        onConfirm={onConfirm}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Gỡ bán hàng loạt' }));
    expect(onConfirm).not.toHaveBeenCalled();

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gỡ bán hàng loạt' }));
    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });
  });
});

describe('OpsPagination, OpsStatusBadge & useTableUrlState', () => {
  afterEach(() => {
    cleanup();
  });

  it('clamps out-of-range pages and exposes pageSize selector', () => {
    const onPageSizeChange = vi.fn();
    render(
      <OpsPagination
        page={9}
        pageSize={20}
        total={45}
        totalPages={3}
        itemNoun="đơn hàng"
        onPageChange={vi.fn()}
        onPageSizeChange={onPageSizeChange}
      />,
    );

    expect(screen.getByText('41–45 trong 45 đơn hàng')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Số dòng' }), {
      target: { value: '50' },
    });
    expect(onPageSizeChange).toHaveBeenCalledWith(50);
  });

  it('renders OpsStatusBadge variants and syncs URL params via useTableUrlState', () => {
    function Probe() {
      const url = useTableUrlState({ defaultPageSize: 20 });
      const location = useLocation();
      return (
        <div>
          <OpsStatusBadge variant="solid" tone="danger" label="Quá hạn SLA" />
          <output data-testid="page">{url.page}</output>
          <output data-testid="size">{url.pageSize}</output>
          <output data-testid="search">{location.search}</output>
          <button
            type="button"
            onClick={() => {
              url.setParam('status', 'PENDING');
            }}
          >
            Lọc
          </button>
        </div>
      );
    }

    render(
      <MemoryRouter initialEntries={['/ops?page=3&limit=50']}>
        <Probe />
      </MemoryRouter>,
    );

    expect(screen.getByText('Quá hạn SLA')).toBeInTheDocument();
    expect(screen.getByTestId('page')).toHaveTextContent('3');
    expect(screen.getByTestId('size')).toHaveTextContent('50');

    fireEvent.click(screen.getByRole('button', { name: 'Lọc' }));
    expect(screen.getByTestId('page')).toHaveTextContent('1');
    expect(screen.getByTestId('search')).toHaveTextContent('?limit=50&status=PENDING');
  });
});
