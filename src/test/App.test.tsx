import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import App from '../App';

describe('kontia PWA App', () => {
  it('renderiza la marca de la aplicación y el encabezado profesional', () => {
    render(<App />);
    expect(screen.getByText('kontia')).toBeInTheDocument();
    expect(screen.getByText('Control de Cobros & Tarjetas')).toBeInTheDocument();
    const logos = screen.getAllByAltText('kontia');
    expect(logos.length).toBeGreaterThan(0);
    expect(logos[0]).toHaveAttribute('src', '/logo.svg');
  });

  it('muestra las tarjetas de métricas financieras clave', () => {
    render(<App />);
    expect(screen.getByText('Total Clientes')).toBeInTheDocument();
    expect(screen.getByText('Deuda Total')).toBeInTheDocument();
    expect(screen.getByText('Total Recuperado')).toBeInTheDocument();
    expect(screen.getByText('Saldo por Cobrar')).toBeInTheDocument();
  });

  it('renderiza las opciones de navegación y botón de nuevo cliente', () => {
    render(<App />);
    const botonesNuevoCliente = screen.getAllByRole('button', { name: /nuevo cliente/i });
    expect(botonesNuevoCliente.length).toBeGreaterThan(0);
    const enlacesTarjetas = screen.getAllByRole('link', { name: /tarjetas/i });
    expect(enlacesTarjetas.length).toBeGreaterThan(0);
  });
});
