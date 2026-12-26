import { fireEvent, screen } from '@testing-library/react';

/** Opens the transaction form's folded "Details", unless it has opened by itself already. */
export function openDetails() {
  const toggle = screen.getByRole('button', { name: /^Details/ });
  if (toggle.getAttribute('aria-expanded') !== 'true') fireEvent.click(toggle);
}
