import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RoleSelector, type RegistrationRole } from '@/features/auth/components/role-selector';

/**
 * The role answers one question with one answer, and the answer decides whether
 * verification leads to the onboarding wizard or to the storefront. That makes
 * it a radio group, not a pair of toggles (DR-0008, plan §9).
 */

function Harness({ initial = 'customer' as RegistrationRole }) {
  const [role, setRole] = useState<RegistrationRole>(initial);

  return (
    <>
      <p id="question">Bạn đăng ký với tư cách nào?</p>
      <RoleSelector labelledBy="question" value={role} onChange={setRole} />
    </>
  );
}

describe('RoleSelector', () => {
  afterEach(() => {
    cleanup();
  });

  it('is a radiogroup named by the question, with one checked option', () => {
    render(<Harness />);

    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAccessibleName('Bạn đăng ký với tư cách nào?');

    const options = screen.getAllByRole('radio');
    expect(options).toHaveLength(2);
    expect(options.filter((option) => option.getAttribute('aria-checked') === 'true')).toHaveLength(
      1,
    );
  });

  it('keeps exactly one tab stop: the chosen option', () => {
    render(<Harness />);

    const [customer, vendor] = screen.getAllByRole('radio');
    expect(customer).toHaveAttribute('tabindex', '0');
    expect(vendor).toHaveAttribute('tabindex', '-1');
  });

  it('moves the selection with the arrow keys, as a radio group does', () => {
    render(<Harness />);

    const [customer] = screen.getAllByRole('radio');
    expect(customer).toBeDefined();
    fireEvent.keyDown(customer!, { key: 'ArrowRight' });

    const [, vendor] = screen.getAllByRole('radio');
    expect(vendor).toHaveAttribute('aria-checked', 'true');
    expect(customer).toHaveAttribute('aria-checked', 'false');
  });

  it('reports the choice on click', () => {
    const onChange = vi.fn();
    render(<RoleSelector value="customer" onChange={onChange} />);

    const [, vendor] = screen.getAllByRole('radio');
    expect(vendor).toBeDefined();
    fireEvent.click(vendor!);

    expect(onChange).toHaveBeenCalledWith('vendor');
  });
});
