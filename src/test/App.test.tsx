import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import App from '../App';

describe('FinanzasControl PWA App', () => {
  it('renderiza la marca de la aplicación y el encabezado correctamente', () => {
    render(<App />);
    expect(screen.getByText('FinanzasControl')).toBeInTheDocument();
    expect(screen.getByText(/Offline Ready/i)).toBeInTheDocument();
  });

  it('muestra las tarjetas de métricas financieras clave', () => {
    render(<App />);
    expect(screen.getByText('Total Clientes')).toBeInTheDocument();
    expect(screen.getByText('Deuda Total')).toBeInTheDocument();
    expect(screen.getByText('Total Pagado')).toBeInTheDocument();
    expect(screen.getByText('Adeudo Pendiente')).toBeInTheDocument();
  });

  it('renderiza las opciones de navegación y botón de nuevo cliente', () => {
    render(<App />);
    const botonesNuevoCliente = screen.getAllByRole('button', { name: /nuevo cliente/i });
    expect(botonesNuevoCliente.length).toBeGreaterThan(0);
    const enlacesTarjetas = screen.getAllByRole('link', { name: /tarjetas/i });
    expect(enlacesTarjetas.length).toBeGreaterThan(0);
  });
});
