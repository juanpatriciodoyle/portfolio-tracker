import '@testing-library/jest-dom';
import { act, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HelpTip from '../HelpTip';

const renderTip = () => render(<HelpTip term="Money you put in" text="The money you added yourself." />);
const icon = () => screen.getByRole('img', { name: 'About Money you put in' });
const tooltip = () => screen.queryByRole('tooltip');

/** A real mouse enters, then leaves; the close waits a moment so the pointer can cross onto the explanation. */
const CLOSE_DELAY_MS = 200;
const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('HelpTip: opens on hover', () => {
  it('shows the explanation when the pointer rests on the "?"', () => {
    renderTip();
    expect(tooltip()).toBeNull();

    fireEvent.mouseEnter(icon());

    expect(tooltip()).toHaveTextContent('The money you added yourself.');
    expect(icon()).toHaveAttribute('aria-describedby', tooltip()?.id);
  });

  it('closes a moment after the pointer leaves', () => {
    renderTip();
    fireEvent.mouseEnter(icon());
    fireEvent.mouseLeave(icon());
    expect(tooltip()).not.toBeNull();

    wait(CLOSE_DELAY_MS);

    expect(tooltip()).toBeNull();
  });

  it('stays open while the pointer crosses from the "?" onto the explanation', () => {
    renderTip();
    fireEvent.mouseEnter(icon());
    fireEvent.mouseLeave(icon());
    fireEvent.mouseEnter(tooltip() as HTMLElement);
    wait(CLOSE_DELAY_MS * 2);
    expect(tooltip()).not.toBeNull();

    fireEvent.mouseLeave(tooltip() as HTMLElement);
    wait(CLOSE_DELAY_MS);
    expect(tooltip()).toBeNull();
  });
});

describe('HelpTip: is not a button', () => {
  it('has nothing to click, on the icon or in the explanation', () => {
    renderTip();
    fireEvent.mouseEnter(icon());
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('a mouse click neither opens it nor keeps it open', () => {
    renderTip();
    fireEvent.click(icon());
    fireEvent.pointerUp(icon(), { pointerType: 'mouse' });
    expect(tooltip()).toBeNull();

    fireEvent.mouseEnter(icon());
    fireEvent.click(icon());
    fireEvent.mouseLeave(icon());
    wait(CLOSE_DELAY_MS);
    expect(tooltip()).toBeNull();
  });

  it('a press does not take the focus, which would hold it open', () => {
    renderTip();
    const press = createEvent.mouseDown(icon());
    fireEvent(icon(), press);
    expect(press.defaultPrevented).toBe(true);
  });
});

describe('HelpTip: keyboard and touch', () => {
  it('opens when the keyboard reaches it, and closes when focus leaves', () => {
    renderTip();
    expect(icon()).toHaveAttribute('tabindex', '0');

    fireEvent.focus(icon());
    expect(tooltip()).not.toBeNull();

    fireEvent.blur(icon());
    expect(tooltip()).toBeNull();
  });

  it('a touch shows it, since there is no hover, until a touch elsewhere', () => {
    renderTip();
    fireEvent.pointerUp(icon(), { pointerType: 'touch' });
    expect(tooltip()).not.toBeNull();

    fireEvent.pointerDown(document.body, { pointerType: 'touch' });
    expect(tooltip()).toBeNull();
  });

  it('closes on Esc even while the pointer is still on it', () => {
    renderTip();
    fireEvent.mouseEnter(icon());

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(tooltip()).toBeNull();
  });
});
