import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PdfPicker from '../PdfPicker';

const zone = () => document.querySelector('.pdf-picker') as HTMLElement;
const input = () => screen.getByLabelText('Choose bill PDFs') as HTMLInputElement;

describe('PdfPicker', () => {
  it('opens the file chooser from its button', () => {
    render(<PdfPicker onFiles={vi.fn()} large />);
    const open = vi.spyOn(input(), 'click').mockImplementation(() => undefined);
    fireEvent.click(screen.getByRole('button'));
    expect(open).toHaveBeenCalled();
  });

  it('lights up while something is dragged over it, and not after', () => {
    render(<PdfPicker onFiles={vi.fn()} />);
    expect(fireEvent.dragOver(zone())).toBe(false);
    expect(zone()).toHaveClass('is-dragging');
    fireEvent.dragLeave(zone());
    expect(zone()).not.toHaveClass('is-dragging');
  });

  it('takes a dropped file by its name when it has no type, and reports nothing for an empty choice', () => {
    const onFiles = vi.fn();
    render(<PdfPicker onFiles={onFiles} />);
    const untyped = new File(['x'], 'Bill.PDF');
    fireEvent.drop(zone(), { dataTransfer: { files: [untyped] } });
    expect(onFiles).toHaveBeenCalledWith([untyped]);
    fireEvent.change(input(), { target: { files: [] } });
    expect(onFiles).toHaveBeenCalledTimes(1);
  });
});
