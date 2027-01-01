import { useEffect } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useQuietZone } from '../useQuietZone';

const asked: { isQuiet: () => boolean } = { isQuiet: () => false };
const isQuiet = () => asked.isQuiet();
function Screen({ onChange }: { onChange: (quiet: boolean) => void }) {
  const answer = useQuietZone(onChange);
  useEffect(() => {
    asked.isQuiet = answer;
  });
  return (
    <>
      <div className="login__card">
        <button type="button">way in</button>
      </div>
      <button type="button">elsewhere</button>
    </>
  );
}
const draw = () => {
  const onChange = vi.fn();
  const view = render(<Screen onChange={onChange} />);
  return { onChange, ...view };
};
const wayIn = () => screen.getByRole('button', { name: 'way in' });
const elsewhere = () => screen.getByRole('button', { name: 'elsewhere' });
/** How the browser says focus came from the keyboard. */
const focusVisible = (element: HTMLElement, answer: () => boolean) => {
  const real = element.matches.bind(element);
  vi.spyOn(element, 'matches').mockImplementation((selector) => (selector === ':focus-visible' ? answer() : real(selector)));
};

afterEach(() => vi.restoreAllMocks());

describe('useQuietZone', () => {
  it('follows the pointer in and out of the ways in, and stops listening when gone', () => {
    const { onChange, unmount } = draw();
    fireEvent.pointerOver(wayIn());
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(isQuiet()).toBe(true);
    fireEvent.pointerOver(elsewhere());
    expect(onChange).toHaveBeenLastCalledWith(false);

    const button = elsewhere();
    unmount();
    onChange.mockClear();
    fireEvent.pointerOver(button);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('is held by keyboard focus there, not by the focus a click leaves', () => {
    const { onChange } = draw();
    let keyboard = false;
    focusVisible(wayIn(), () => keyboard);
    wayIn().focus();
    expect(onChange).toHaveBeenLastCalledWith(false);
    wayIn().blur();
    keyboard = true;
    wayIn().focus();
    expect(onChange).toHaveBeenLastCalledWith(true);
    elsewhere().focus();
    expect(isQuiet()).toBe(false);
  });

  it('takes any focus there as the keyboard where the browser cannot tell', () => {
    draw();
    focusVisible(wayIn(), () => {
      throw new Error('unknown selector');
    });
    wayIn().focus();
    expect(isQuiet()).toBe(true);
  });
});
