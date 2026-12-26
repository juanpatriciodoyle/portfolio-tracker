import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useLandingFocus } from '../useLandingFocus';

function Question() {
  const ref = useLandingFocus<HTMLHeadingElement>();
  return (
    <h2 ref={ref} tabIndex={-1}>
      question
    </h2>
  );
}

const page = (asked: boolean) => (
  <main tabIndex={-1}>
    <button type="button">elsewhere</button>
    {asked && <Question />}
  </main>
);

describe('useLandingFocus', () => {
  it('lands on what appears when focus is nowhere', () => {
    render(page(true));
    expect(screen.getByRole('heading')).toHaveFocus();
  });

  it('lands on it from the page that holds it, where some browsers leave focus after a click', () => {
    const { rerender } = render(page(false));
    screen.getByRole('main').focus();
    rerender(page(true));
    expect(screen.getByRole('heading')).toHaveFocus();
  });

  it('leaves alone a person who is busy elsewhere', () => {
    const { rerender } = render(page(false));
    screen.getByRole('button').focus();
    rerender(page(true));
    expect(screen.getByRole('button')).toHaveFocus();
  });
});
