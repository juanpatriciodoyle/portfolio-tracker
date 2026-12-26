import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { gainPercentFigure, figureText, moneyFigure } from '../../lib/money';
import AnimatedFigure from '../AnimatedFigure';
import MotionRoot from '../MotionRoot';

describe('AnimatedFigure', () => {
  it.each([
    ['an amount in euros', moneyFigure(468414.37, 'EUR', { locale: 'en-GB' }), true],
    ['a loss in pesos', moneyFigure(-1800, 'ARS', { locale: 'es-AR' }), false],
    ['a gain in percent', gainPercentFigure(38.4, 'en-US'), false],
  ])('writes %s as its label does, inside the app’s strict motion setup', (_label, figure, quietCents) => {
    render(
      <MotionRoot>
        <AnimatedFigure figure={figure} text={figureText(figure)} quietCents={quietCents} />
      </MotionRoot>
    );

    const shown = screen.getByRole('img');
    expect(shown).toHaveAccessibleName(figureText(figure));
    // The number's own readable copy, drawn unseen by AnimateNumber, reads the same.
    expect(shown.firstElementChild?.firstElementChild?.textContent).toBe(figureText(figure));
    expect(shown.classList.contains('roll--quiet')).toBe(quietCents);
  });
});
