import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useLoginRoom } from '../useLoginRoom';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

const box = (element: HTMLElement, top: number, height: number) => {
  Object.defineProperty(element, 'offsetTop', { configurable: true, value: top });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
};
const content = () => {
  const main = document.body.appendChild(document.createElement('div'));
  main.className = 'login__content';
  const card = main.appendChild(document.createElement('div'));
  box(main, 40, 0);
  box(card, 10, 200);
  return { main, card };
};
function Screen({ onBottom }: { onBottom: (bottom: number) => void }) {
  useLoginRoom(onBottom);
  return null;
}

describe('useLoginRoom', () => {
  it('says how far down the words and card reach, again when the window or the card changes', () => {
    let changed: () => void = () => undefined;
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          changed = callback;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    const { card } = content();
    const onBottom = vi.fn();
    const view = render(<Screen onBottom={onBottom} />);
    expect(onBottom).toHaveBeenLastCalledWith(250);

    box(card, 10, 260);
    changed();
    expect(onBottom).toHaveBeenLastCalledWith(310);
    box(card, 10, 100);
    window.dispatchEvent(new Event('resize'));
    expect(onBottom).toHaveBeenLastCalledWith(150);

    view.unmount();
    expect(disconnect).toHaveBeenCalled();
    onBottom.mockClear();
    window.dispatchEvent(new Event('resize'));
    expect(onBottom).not.toHaveBeenCalled();
  });

  it('stays quiet with no sign-in content, and works without ResizeObserver', () => {
    const onBottom = vi.fn();
    render(<Screen onBottom={onBottom} />).unmount();
    expect(onBottom).not.toHaveBeenCalled();

    vi.stubGlobal('ResizeObserver', undefined);
    content();
    render(<Screen onBottom={onBottom} />);
    expect(onBottom).toHaveBeenCalledWith(250);
  });
});
