import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RecurringForm } from './RecurringForm';
it('defaults to the computer named zone but requires explicit gap, fold and duration choices', async () => {
  const changed = jest.fn();
  render(<RecurringForm onChange={changed} />);
  fireEvent.click(screen.getByLabelText('Repeat this event'));
  expect(screen.getByLabelText('Series timezone')).toHaveValue(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  for (const label of ['When a local time does not exist', 'When a local time occurs twice', 'Across clock changes']) {
    expect(screen.getByLabelText(label)).toHaveValue('');
    expect(screen.getByLabelText(label)).toBeRequired();
  }
  fireEvent.change(screen.getByLabelText('Series timezone'), {target:{value:'Europe/Berlin'}});
  fireEvent.change(screen.getByLabelText('When a local time does not exist'), {target:{value:'shift_forward'}});
  fireEvent.change(screen.getByLabelText('When a local time occurs twice'), {target:{value:'second'}});
  fireEvent.change(screen.getByLabelText('Across clock changes'), {target:{value:'wall_clock'}});
  await waitFor(() => expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({timezone:'Europe/Berlin',gap_policy:'shift_forward',fold_policy:'second',duration_mode:'wall_clock'})));
});
it('keeps supplied per-series policy values', () => {
  render(<RecurringForm onChange={jest.fn()} initialRule={{frequency:'MONTHLY',interval:1,timezone:'America/New_York',gap_policy:'skip',fold_policy:'first',duration_mode:'elapsed'}} />);
  expect(screen.getByLabelText('Series timezone')).toHaveValue('America/New_York');
  expect(screen.getByLabelText('When a local time does not exist')).toHaveValue('skip');
  expect(screen.getByLabelText('Across clock changes')).toHaveValue('elapsed');
  expect(screen.getByText(/last day of that month/)).toBeInTheDocument();
});
