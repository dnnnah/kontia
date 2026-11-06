import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import App from '../App';
import { db } from '../db';

describe('kontia PWA App - Autenticación y Gate', () => {
  beforeEach(async () => {
    localStorage.clear();
    await db.usuarios.clear();
    await db.clientes.clear();
    await db.tarjetas.clear();
  });

  it('muestra la pantalla de autenticación obligatoria si no hay sesión activa', async () => {
    render(<App />);

    expect(screen.getByText('kontia')).toBeInTheDocument();
    expect(screen.getByText(/Control inteligente de cobros/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /iniciar sesión/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /crear cuenta/i })).toBeInTheDocument();
    expect(screen.getByText(/¿olvidaste tu contraseña\?/i)).toBeInTheDocument();

    const logos = screen.getAllByAltText('kontia');
    expect(logos.length).toBeGreaterThan(0);
    expect(logos[0]).toHaveAttribute('src', '/logo.svg');
  });

  it('permite alternar entre inicio de sesión, creación de cuenta y recuperación', async () => {
    render(<App />);

    // Pestaña Crear Cuenta
    const botonCrearCuenta = screen.getByRole('button', { name: /crear cuenta/i });
    fireEvent.click(botonCrearCuenta);

    expect(screen.getByPlaceholderText('Ej. Carlos')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Ej. Mendoza')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('ej. carlosmendoza')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('tu@correo.com')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /crear cuenta y comenzar/i })).toBeInTheDocument();

    // Modo Recuperar Contraseña
    const botonIniciarSesionTab = screen.getByRole('button', { name: /iniciar sesión/i });
    fireEvent.click(botonIniciarSesionTab);

    const linkOlvido = screen.getByText(/¿olvidaste tu contraseña\?/i);
    fireEvent.click(linkOlvido);

    expect(screen.getByText(/recuperar contraseña/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText('tu@correo.com')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Nombre')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Apellido')).toBeInTheDocument();
  });

  it('accede al dashboard completo cuando el usuario tiene una sesión activa', async () => {
    // Simular usuario existente con sesión guardada en localStorage
    const usuarioId = await db.usuarios.add({
      nombre: 'Alejandro',
      apellido: 'López',
      usuario: 'alexlopez',
      correo: 'alex@kontia.app',
      contrasena: '12345',
      fecha_creacion: new Date().toISOString(),
    });
    localStorage.setItem('kontia_active_user_id', String(usuarioId));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Alejandro/i)).toBeInTheDocument();
      expect(screen.getByText('Total Clientes')).toBeInTheDocument();
      expect(screen.getByText('Deuda Total')).toBeInTheDocument();
      expect(screen.getByText('Total Recuperado')).toBeInTheDocument();
      expect(screen.getByText('Saldo por Cobrar')).toBeInTheDocument();
    });

    const enlacesTarjetas = screen.getAllByRole('link', { name: /tarjetas/i });
    expect(enlacesTarjetas.length).toBeGreaterThan(0);
  });

  it('aísla métricas y no muestra deudas ni clientes de cuentas anteriores para un usuario nuevo', async () => {
    // Usuario 1 previo con clientes, deudas y pagos
    const usuario1Id = await db.usuarios.add({
      nombre: 'Usuario Anterior',
      apellido: 'Prueba',
      usuario: 'ant_user',
      correo: 'ant@kontia.app',
      contrasena: '12345',
      fecha_creacion: new Date().toISOString(),
    });

    const cliente1Id = await db.clientes.add({
      usuario_id: usuario1Id,
      nombre: 'Cliente Deuda Anterior',
      telefono: '5511223344',
      tipo_deuda: 'Préstamo personal',
      token_compartir: 'token-ant-1',
      fecha_creacion: new Date().toISOString(),
    });

    await db.deudas.add({
      cliente_id: cliente1Id,
      monto_total: 5000,
      descripcion: 'Deuda anterior',
      fecha_registro: '2026-11-01',
      fecha_creacion: new Date().toISOString(),
    });

    await db.pagos.add({
      cliente_id: cliente1Id,
      monto: 2000,
      metodo_pago: 'efectivo',
      fecha_pago: '2026-11-02',
      fecha_creacion: new Date().toISOString(),
    });

    // Usuario 2 nuevo sin clientes ni deudas
    const usuario2Id = await db.usuarios.add({
      nombre: 'Nuevo Usuario',
      apellido: 'Limpio',
      usuario: 'nuevo_user',
      correo: 'nuevo@kontia.app',
      contrasena: '12345',
      fecha_creacion: new Date().toISOString(),
    });

    localStorage.setItem('kontia_active_user_id', String(usuario2Id));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Nuevo Usuario/i)).toBeInTheDocument();
      // Total de clientes debe ser 0
      expect(screen.getByText('0')).toBeInTheDocument();
      // Las métricas deben reflejar $0.00 y no la deuda de $5,000.00 del usuario anterior
      const ceros = screen.getAllByText('$0.00');
      expect(ceros.length).toBeGreaterThanOrEqual(3);
    });

    // No debe mostrar el cliente del usuario anterior
    expect(screen.queryByText('Cliente Deuda Anterior')).not.toBeInTheDocument();
  });
});
