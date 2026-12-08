import { act, fireEvent, render, screen } from '@testing-library/react';
import { ThemeToggle } from '@/lib/components/ThemeToggle';
import { THEME_STORAGE_KEY, themeInitScript } from '@/lib/theme/theme';

beforeEach(() => { document.documentElement.dataset.theme = 'dark'; });
afterEach(() => { jest.restoreAllMocks(); });

it('switches both ways and persists the explicit theme choice', () => {
  render(<ThemeToggle />);
  fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
});

it('restores the saved choice before the page renders', () => {
  localStorage.setItem(THEME_STORAGE_KEY, 'light');
  new Function(themeInitScript)();
  expect(document.documentElement.dataset.theme).toBe('light');
  render(<ThemeToggle />);
  expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeInTheDocument();
});

it('uses the current dark appearance when storage contains an invalid value', () => {
  localStorage.setItem(THEME_STORAGE_KEY, 'unexpected-theme');
  new Function(themeInitScript)();
  expect(document.documentElement.dataset.theme).toBe('dark');
});

it('allows switching in the current tab even if preference storage is blocked', () => {
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable'); });
  render(<ThemeToggle />);
  fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeInTheDocument();
});

it('syncs a theme change from another tab and retains menu semantics', () => {
  render(<ThemeToggle menuItem />);
  act(() => { window.dispatchEvent(new StorageEvent('storage', { key: THEME_STORAGE_KEY, newValue: 'light' })); });
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(screen.getByRole('menuitem', { name: 'Switch to dark mode' })).toBeInTheDocument();
});
