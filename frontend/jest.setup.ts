import '@testing-library/jest-dom';
Object.defineProperty(window, 'matchMedia', { writable: true, value: jest.fn(() => ({ matches: false, addListener: jest.fn(), removeListener: jest.fn(), addEventListener: jest.fn(), removeEventListener: jest.fn() })) });
beforeEach(() => { global.fetch = jest.fn(); localStorage.clear(); });
