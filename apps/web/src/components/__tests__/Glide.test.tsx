import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useGlide } from '../../hooks/useGlide';
import { GlideProvider, Glides } from '../Glide';

function Probe() {
  const { glide, gliding, asked } = useGlide();
  return (
    <button type="button" onClick={glide}>
      {`${gliding} ${asked}`}
    </button>
  );
}

describe('glide', () => {
  it('is on for the frame the change is drawn in, and off again even when nothing had to move', async () => {
    render(
      <GlideProvider>
        <Probe />
      </GlideProvider>,
    );
    const probe = screen.getByRole('button');
    expect(probe).toHaveTextContent('false 0');

    fireEvent.click(probe);
    expect(probe).toHaveTextContent('true 1');

    await waitFor(() => expect(probe).toHaveTextContent('false 1'));
  });

  it('does nothing without a provider, so a piece on its own works as it is', () => {
    render(<Probe />);
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('button')).toHaveTextContent('false 0');
  });

  it('wraps what can be pushed without changing what is in it', () => {
    render(
      <Glides className="pushed">
        <p>Under the table</p>
      </Glides>,
    );
    expect(screen.getByText('Under the table').parentElement).toHaveClass('pushed');
  });
});
