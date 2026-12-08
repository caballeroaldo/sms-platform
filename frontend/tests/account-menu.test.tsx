import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AccountMenu } from '@/lib/components/AccountMenu';

const mockPush = jest.fn();
const mockLogout = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/lib/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'staff-test', email: 'staff@example.com', role: 'USER' }, logout: mockLogout }) }));
beforeEach(() => { mockPush.mockReset(); mockLogout.mockReset().mockResolvedValue(true); document.documentElement.dataset.theme = 'dark'; });
function openMenu() {
  render(<><AccountMenu /><button>Outside menu</button></>);
  fireEvent.click(screen.getByRole('button', { name: 'Account menu for Staff' }));
  const theme = screen.getByRole('menuitem', { name: 'Switch to light mode' });
  act(() => theme.focus());
  return theme;
}
it('keeps account navigation clickable when a browser blurs without a related target', () => {
  const theme = openMenu();
  fireEvent.blur(theme, { relatedTarget: null });
  fireEvent.click(screen.getByRole('menuitem', { name: 'Account & security' }));
  expect(mockPush).toHaveBeenCalledWith('/account');
  expect(screen.queryByRole('menu')).not.toBeInTheDocument();
});
it('keeps theme switching clickable after a null-target blur', () => {
  const theme = openMenu();
  fireEvent.blur(theme, { relatedTarget: null });
  fireEvent.click(screen.getByRole('menuitem', { name: 'Switch to light mode' }));
  expect(document.documentElement.dataset.theme).toBe('light');
});
it('keeps logout clickable after a null-target blur', async () => {
  const theme = openMenu();
  fireEvent.blur(theme, { relatedTarget: null });
  fireEvent.click(screen.getByRole('menuitem', { name: 'Log out' }));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/login'));
  expect(mockLogout).toHaveBeenCalledTimes(1);
});
it('closes on outside pointer input', () => {
  openMenu(); fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside menu' }));
  expect(screen.queryByRole('menu')).not.toBeInTheDocument();
});
it('closes when keyboard focus moves outside', () => {
  openMenu(); act(() => screen.getByRole('button', { name: 'Outside menu' }).focus());
  expect(screen.queryByRole('menu')).not.toBeInTheDocument();
});
it('preserves keyboard navigation and returns focus on Escape', () => {
  openMenu();
  fireEvent.keyDown(document.activeElement!, { key: 'End' });
  expect(screen.getByRole('menuitem', { name: 'Log out' })).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: 'Home' });
  expect(screen.getByRole('menuitem', { name: 'Switch to light mode' })).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
  expect(screen.getByRole('menuitem', { name: 'Account & security' })).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Account menu for Staff' })).toHaveFocus();
});
