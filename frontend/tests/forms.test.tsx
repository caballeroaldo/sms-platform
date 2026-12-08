import { fireEvent, render, screen } from '@testing-library/react';
import { TemplateForm } from '@/lib/components/TemplateForm';
import type { Template } from '@/lib/types';

describe('Template form state', () => {
  it('allows stable editing and submits the composed values', () => {
    const submit = jest.fn();
    render(<TemplateForm onSubmit={submit} onCancel={jest.fn()} />);
    fireEvent.change(screen.getByLabelText(/Template Name/), { target: { value: 'Reminder' } });
    fireEvent.change(screen.getByLabelText(/Content/), { target: { value: 'Hi {{firstName}}' } });
    expect(screen.getByDisplayValue('Reminder')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Add Template'));
    expect(submit).toHaveBeenCalledWith({ name: 'Reminder', category: 'NOTIFICATION', content: 'Hi {{firstName}}' });
  });
  it('rejects blank submissions and resets when the edited record changes', () => {
    const submit = jest.fn();
    const { rerender } = render(<TemplateForm onSubmit={submit} onCancel={jest.fn()} />);
    fireEvent.click(screen.getByText('Add Template')); expect(submit).not.toHaveBeenCalled();
    const template = { id: 'two', name: 'New record', content: 'Actual text', category: 'MARKETING' } as Template;
    rerender(<TemplateForm template={template} onSubmit={submit} onCancel={jest.fn()} />);
    expect(screen.getByDisplayValue('New record')).toBeInTheDocument();
  });
});
