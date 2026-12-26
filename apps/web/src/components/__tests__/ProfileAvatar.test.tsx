import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ProfileAvatar from '../ProfileAvatar';

const button = () => screen.getByRole('button', { name: 'Profile and living phases' });

describe('ProfileAvatar', () => {
  it('shows the initials of the saved name instead of the generic icon', () => {
    render(<ProfileAvatar onOpen={vi.fn()} fullName="Juan Patricio Doyle" />);

    expect(button()).toHaveTextContent('JD');
    expect(button()).toHaveClass('profile-avatar');
  });

  it('keeps the generic icon until a name exists', () => {
    render(<ProfileAvatar onOpen={vi.fn()} fullName={null} />);

    expect(button()).toHaveClass('profile-entry-button');
    expect(button().querySelector('.profile-entry__mark')).not.toHaveTextContent(/[A-Z]/);
  });

  it('keeps the generic icon while the profile loads', () => {
    render(<ProfileAvatar onOpen={vi.fn()} />);

    expect(button()).toHaveClass('profile-entry-button');
  });

  it('opens the profile when pressed', () => {
    const onOpen = vi.fn();
    render(<ProfileAvatar onOpen={onOpen} />);

    fireEvent.click(button());

    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
