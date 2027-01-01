import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SellablePosition } from '../../lib/saleRules';
import OwnedHoldingPicker from '../OwnedHoldingPicker';

const position = (symbol: string, name: string, quantity: number): SellablePosition => ({ symbol, name, quantity, assetClass: 'Stock', sector: 'Technology', region: 'Europe' });
const held = [position('AAPL', 'Apple', 3), position('ASML', 'ASML Holding', 1.5), position('GONE', 'Sold out', 0)];

const draw = (selected: SellablePosition | null = null) => {
  const onSelect = vi.fn();
  render(<OwnedHoldingPicker positions={held} selected={selected} onSelect={onSelect} />);
  return { onSelect, input: screen.getByRole('combobox') };
};
const options = () => screen.queryAllByRole('option').map((option) => option.textContent);
const key = (input: HTMLElement, name: string) => fireEvent.keyDown(input, { key: name });

describe('OwnedHoldingPicker', () => {
  it('says so when there is nothing to sell', () => {
    render(<OwnedHoldingPicker positions={[position('GONE', 'Sold out', 0)]} selected={null} onSelect={vi.fn()} />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('lists only what is still held, and narrows it by name or ticker', () => {
    const { input } = draw();
    expect(options()).toEqual([]);
    fireEvent.focus(input);
    expect(options()).toHaveLength(2);
    fireEvent.change(input, { target: { value: 'holding' } });
    expect(options()).toEqual([expect.stringContaining('ASML')]);
    fireEvent.change(input, { target: { value: 'zzz' } });
    expect(options()).toEqual([]);
    expect(screen.getByRole('listbox')).not.toBeEmptyDOMElement();
    // Enter with nothing to pick picks nothing
    expect(key(input, 'Enter')).toBe(true);
  });

  it('is worked with the keyboard, staying inside the list', () => {
    const { input, onSelect } = draw();
    key(input, 'ArrowDown');
    key(input, 'ArrowDown');
    key(input, 'ArrowDown');
    key(input, 'Enter');
    expect(onSelect).toHaveBeenLastCalledWith(held[1]);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    key(input, 'ArrowDown');
    key(input, 'ArrowUp');
    key(input, 'ArrowUp');
    key(input, 'Enter');
    expect(onSelect).toHaveBeenLastCalledWith(held[0]);
  });

  it('closes on Escape, keeping that press from the dialog, and on leaving', () => {
    const { input } = draw();
    fireEvent.focus(input);
    expect(key(input, 'Escape')).toBe(false);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(key(input, 'Escape')).toBe(true);
    fireEvent.focus(input);
    fireEvent.blur(input);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('is picked with the pointer, and shows what was chosen', () => {
    const { input, onSelect } = draw(held[0]);
    expect(input).toHaveValue('AAPL · Apple (Available: 3 units)');
    fireEvent.focus(input);
    expect(screen.getByRole('option', { name: /AAPL/ })).toHaveAttribute('aria-selected', 'true');
    const other = screen.getByRole('option', { name: /ASML/ });
    fireEvent.mouseEnter(other);
    expect(other).toHaveClass('is-active');
    fireEvent.mouseDown(other);
    expect(onSelect).toHaveBeenCalledWith(held[1]);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
