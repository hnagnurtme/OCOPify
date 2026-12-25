/*
 * The primitive layer. Nothing here knows a domain noun (rule 04 §A4): a
 * component that mentions Vendor or Product belongs in `features/` or
 * `entities/`.
 *
 * Shape and visual decisions live here; token values live in
 * `app/styles/globals.css`. A call site chooses, it never defines.
 */

export { CONTROL_HEIGHT, CONTROL_PADDING, CONTROL_SIZE, CONTROL_TEXT } from './control';
export type { ControlSize } from './control';
export { FIELD_BASE, fieldBorder, fieldErrorId } from './field';
export { FOCUS_RING, FOCUS_RING_INSET, FOCUS_RING_WITHIN } from './focus-ring';
export { TEXT_LINK } from './link';
export { FOCUSABLE_SELECTOR, lockBodyScroll, useModalBehaviour } from './modal';
export { navRowClass } from './nav-row';
export type { NavRowOptions } from './nav-row';
export { ToastContext, useToast } from './use-toast';
export type { ToastContextType, ToastMessage } from './use-toast';
export { AddressSelect } from './address-select';
export type { AddressLevel, AddressSelectProps } from './address-select';
export { Alert } from './alert';
export type { AlertProps, AlertTone } from './alert';
export { Avatar } from './avatar';
export type { AvatarProps } from './avatar';
export { Badge } from './badge';
export type { BadgeProps, BadgeTone } from './badge';
export { Button, buttonVariants } from './button';
export type { ButtonProps, ButtonSize, ButtonVariant } from './button';
export { CanAction } from './can-action';
export type { CanActionProps } from './can-action';
export { Card } from './card';
export type { CardProps } from './card';
export { CheckboxGroup } from './checkbox-group';
export type { CheckboxGroupOption, CheckboxGroupProps } from './checkbox-group';
export { CheckboxField } from './checkbox-field';
export type { CheckboxFieldProps } from './checkbox-field';
export { ConfirmDialog } from './confirm-dialog';
export type { ConfirmDialogProps } from './confirm-dialog';
export { DataList } from './data-list';
export type { DataListEntry, DataListProps } from './data-list';
export { DateTimeField } from './datetime-field';
export type { DateTimeFieldProps, DateTimeMode } from './datetime-field';
export { DeviceFrame } from './device-frame';
export type { DeviceFrameProps } from './device-frame';
export { Dialog } from './dialog';
export type { DialogProps, DialogWidth } from './dialog';
export { DividerLabel } from './divider-label';
export { Divider } from './divider';
export type { DividerProps } from './divider';
export { Drawer } from './drawer';
export type { DrawerProps } from './drawer';
export { EmptyState } from './empty-state';
export type { EmptyStateProps } from './empty-state';
export { ErrorState } from './error-state';
export type { ErrorStateProps } from './error-state';
export { FieldArray } from './field-array';
export type { FieldArrayProps } from './field-array';
export { FieldError } from './field-error';
export type { FieldErrorProps } from './field-error';
export { FileInput } from './file-input';
export type { FileInputProps } from './file-input';
export { StorefrontFooter } from './footer';
export { IconButton } from './icon-button';
export type { IconButtonProps } from './icon-button';
export { IconText } from './icon-text';
export { ImageField } from './image-field';
export type { ImageFieldProps, ImageFieldShape } from './image-field';
export {
  RecordAddressField,
  RecordBankFields,
  RecordDocumentPreview,
  RecordField,
  RecordFields,
  RecordSection,
  joinAddress,
} from './record-view';
export type { RecordAddressFieldProps, RecordBankFieldsProps, RecordDocument } from './record-view';
export { Input } from './input';
export type { InputProps } from './input';
export { Label } from './label';
export type { LabelProps } from './label';
export { OcopifyLogo } from './logo';
export type { OcopifyLogoProps } from './logo';
export { MissingList } from './missing-list';
export type { MissingEntry, MissingListProps } from './missing-list';
export { NavGroup } from './nav-group';
export type { NavGroupProps } from './nav-group';
export { NavItem } from './nav-item';
export type { NavItemProps } from './nav-item';
export { NumberField } from './number-field';
export type { NumberFieldProps } from './number-field';
export { OtpInput } from './otp-input';
export type { OtpInputProps } from './otp-input';
export { PageHeader } from './page-header';
export type { PageHeaderProps } from './page-header';
export { PageLoader } from './page-loader';
export { PageShell } from './page-shell';
export type { PageShellProps } from './page-shell';
export { Pagination } from './pagination';
export type { PaginationProps } from './pagination';
export { SeriesChart } from './series-chart';
export type {
  SeriesChartBucket,
  SeriesChartProps,
  SeriesChartSeries,
  SeriesTone,
} from './series-chart';
export { StatTile } from './stat-tile';
export type { StatTileDelta, StatTileProps } from './stat-tile';
export { ProgressBar } from './progress-bar';
export type { ProgressBarProps } from './progress-bar';
export { SegmentedControl } from './segmented-control';
export type { SegmentedControlOption } from './segmented-control';
export { Select } from './select';
export type { SelectOption, SelectProps } from './select';
export { SidePanel } from './side-panel';
export type { SidePanelProps, SidePanelWidth } from './side-panel';
export { Skeleton, SkeletonTable } from './skeleton';
export type { SkeletonProps, SkeletonTableProps } from './skeleton';
export { Spinner } from './spinner';
export type { SpinnerProps } from './spinner';
export { Stack } from './stack';
export type { StackProps } from './stack';
export { StatusChip } from './status-chip';
export type { StatusChipProps } from './status-chip';
export { Timeline } from './timeline';
export type { TimelineEntry, TimelineProps, TimelineTone } from './timeline';

export { StepChain, stepPanelId } from './step-chain';
export type { StepChainEntry, StepChainProps, StepChainState } from './step-chain';
export { StepRail } from './step-rail';
export type { StepRailEntry, StepRailProps, StepRailState } from './step-rail';
export { StickyFormBar } from './sticky-form-bar';
export type { StickyFormBarProps } from './sticky-form-bar';
export { Tabs } from './tabs';
export type { TabOption, TabsProps } from './tabs';
export { TaxIdField } from './tax-id-field';
export type { TaxIdFieldProps } from './tax-id-field';
export { Textarea } from './textarea';
export type { TextareaProps } from './textarea';
export { ToastProvider } from './toast';
export { TypeCard } from './type-card';
export type { TypeCardProps } from './type-card';
export { UploadProgress } from './upload-progress';
export type { UploadProgressProps, UploadStatus } from './upload-progress';

export * from './chart';
export * from './table';
