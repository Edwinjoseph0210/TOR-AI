import { render, screen } from '@testing-library/react';
import App from './App';

test('renders sign in title', () => {
  render(<App />);
  const heading = screen.getByText(/welcome back/i);
  expect(heading).toBeInTheDocument();
});
