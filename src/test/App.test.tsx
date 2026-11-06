import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import App from '../App';

describe('FinanzasControl PWA App', () => {
  it('renders application brand and header correctly', () => {
    render(<App />);
    expect(screen.getByText('FinanzasControl')).toBeInTheDocument();
    expect(screen.getByText(/Offline Ready/i)).toBeInTheDocument();
  });

  it('displays the key financial metrics cards', () => {
    render(<App />);
    expect(screen.getByText('Total Clientes')).toBeInTheDocument();
    expect(screen.getByText('Deuda Total')).toBeInTheDocument();
    expect(screen.getByText('Total Pagado')).toBeInTheDocument();
    expect(screen.getByText('Adeudo Pendiente')).toBeInTheDocument();
  });

  it('renders quick action buttons', () => {
    render(<App />);
    expect(screen.getByText('+ Nuevo Cliente')).toBeInTheDocument();
    expect(screen.getByText('+ Registrar Pago')).toBeInTheDocument();
  });
});
