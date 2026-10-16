import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { AddressSelect, TaxIdField, UploadProgress } from '@/shared/ui';

/*
 * The tax id is the field the onboarding wizard gets wrong most often: three
 * places used to disagree about whether 13 digits need a hyphen. The field
 * formats rather than validates, so a pasted number can always be corrected.
 */
describe('TaxIdField', () => {
  function Harness() {
    const [value, setValue] = useState('');
    return <TaxIdField label="Mã số thuế" value={value} onValueChange={setValue} />;
  }

  it('leaves a 10-digit number alone', async () => {
    render(<Harness />);
    const field = screen.getByLabelText('Mã số thuế');

    await userEvent.type(field, '0101234567');

    expect(field).toHaveValue('0101234567');
  });

  it('inserts the hyphen once the branch number starts', async () => {
    render(<Harness />);
    const field = screen.getByLabelText('Mã số thuế');

    await userEvent.type(field, '0101234567001');

    expect(field).toHaveValue('0101234567-001');
  });

  it('drops characters that cannot appear in a tax id instead of refusing input', async () => {
    render(<Harness />);
    const field = screen.getByLabelText('Mã số thuế');

    await userEvent.type(field, '01-0a1b2c3456 7');

    expect(field).toHaveValue('0101234567');
  });

  it('offers a numeric keypad, not the telephone one', () => {
    render(<Harness />);
    expect(screen.getByLabelText('Mã số thuế')).toHaveAttribute('inputmode', 'numeric');
  });
});

/*
 * Picking a province must leave the district unusable until it is re-answered.
 * Without that, the form posts a province/district pair that does not exist and
 * the courier quote is computed for the wrong place.
 */
describe('AddressSelect', () => {
  const provinces = [{ value: 'dak-lak', label: 'Đắk Lắk' }];
  const districts = [{ value: 'buon-don', label: 'Buôn Đôn' }];

  it('disables a level whose parent has no answer yet', () => {
    render(
      <AddressSelect
        levels={[
          { label: 'Tỉnh/Thành', value: '', options: provinces, onChange: vi.fn() },
          { label: 'Quận/Huyện', value: '', options: districts, onChange: vi.fn() },
        ]}
      />,
    );

    expect(screen.getByLabelText('Tỉnh/Thành')).toBeEnabled();
    expect(screen.getByLabelText('Quận/Huyện')).toBeDisabled();
  });

  it('enables the child once the parent is answered', () => {
    render(
      <AddressSelect
        levels={[
          { label: 'Tỉnh/Thành', value: 'dak-lak', options: provinces, onChange: vi.fn() },
          { label: 'Quận/Huyện', value: '', options: districts, onChange: vi.fn() },
        ]}
      />,
    );

    expect(screen.getByLabelText('Quận/Huyện')).toBeEnabled();
  });

  it('keeps a level disabled while its own options are loading', () => {
    render(
      <AddressSelect
        levels={[
          { label: 'Tỉnh/Thành', value: 'dak-lak', options: provinces, onChange: vi.fn() },
          { label: 'Quận/Huyện', value: '', options: [], isLoading: true, onChange: vi.fn() },
        ]}
      />,
    );

    expect(screen.getByLabelText('Quận/Huyện')).toBeDisabled();
  });

  it('reports the chosen value, not the event', async () => {
    const onChange = vi.fn();
    render(
      <AddressSelect levels={[{ label: 'Tỉnh/Thành', value: '', options: provinces, onChange }]} />,
    );

    await userEvent.selectOptions(screen.getByLabelText('Tỉnh/Thành'), 'dak-lak');

    expect(onChange).toHaveBeenCalledWith('dak-lak');
  });
});

/*
 * The R2 upload is three hops, and failing at the third leaves the bytes in the
 * bucket with no row pointing at them. `confirming` exists so the UI can say
 * which hop broke, and so the retry can call the third one alone.
 */
describe('UploadProgress', () => {
  const labels = {
    retryLabel: 'Thử lại',
    removeLabel: 'Xoá',
    progressLabel: 'Đang tải lên',
  };

  it('shows the bar while bytes are moving', () => {
    render(
      <UploadProgress fileName="giay-phep-dkkd.jpg" status="uploading" percent={42} {...labels} />,
    );

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('holds the bar at the end while the upload is being confirmed', () => {
    render(<UploadProgress fileName="giay-phep-dkkd.jpg" status="confirming" {...labels} />);

    // Not reset and not hidden: the bytes are there, only the bookkeeping is
    // left, and a bar that restarts reads as a failed upload.
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });

  it('offers retry only on error', () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <UploadProgress
        fileName="giay-phep-dkkd.jpg"
        status="uploading"
        onRetry={onRetry}
        {...labels}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument();

    rerender(
      <UploadProgress
        fileName="giay-phep-dkkd.jpg"
        status="error"
        errorMessage="Mất kết nối, hãy thử lại"
        onRetry={onRetry}
        {...labels}
      />,
    );

    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
    expect(screen.getByText('Mất kết nối, hãy thử lại')).toBeInTheDocument();
  });

  it('hides remove while an upload is in flight, so a half-sent file cannot be orphaned', () => {
    const onRemove = vi.fn();
    render(
      <UploadProgress
        fileName="giay-phep-dkkd.jpg"
        status="uploading"
        onRemove={onRemove}
        {...labels}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Xoá' })).not.toBeInTheDocument();
  });

  it('allows remove once the upload is done', () => {
    render(
      <UploadProgress
        fileName="giay-phep-dkkd.jpg"
        fileSize="2.4 MB"
        status="done"
        onRemove={vi.fn()}
        {...labels}
      />,
    );

    expect(screen.getByRole('button', { name: 'Xoá' })).toBeInTheDocument();
    expect(screen.getByText('2.4 MB')).toBeInTheDocument();
  });
});
