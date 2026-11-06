import { describe, it, expect } from 'vitest';
import { generarEnlaceWhatsApp, generarMensajeCobroWhatsApp } from '../utils/whatsapp';
import { Cliente } from '../types';

describe('Utilidad de Enlaces para WhatsApp - kontia', () => {
  const clienteEjemplo: Cliente = {
    id: 1,
    nombre: 'Juan Perez',
    telefono: '5512345678',
    tipo_deuda: 'Prestamo personal',
    token_compartir: 'abc-123',
    fecha_creacion: '2026-11-01',
  };

  it('genera el mensaje de cobro con saldo pendiente y url del portal', () => {
    const mensaje = generarMensajeCobroWhatsApp(clienteEjemplo, 1500, 'https://kontia.app/portal/abc-123');
    expect(mensaje).toContain('Juan Perez');
    expect(mensaje).toContain('kontia');
    expect(mensaje).toContain('1,500.00');
    expect(mensaje).toContain('https://kontia.app/portal/abc-123');
  });

  it('genera enlace con prefijo internacional de Mexico 52 para telefonos a 10 digitos', () => {
    const enlace = generarEnlaceWhatsApp(clienteEjemplo, 2000, 'https://kontia.app/portal/abc-123');
    expect(enlace).toContain('wa.me/525512345678');
    expect(enlace).toContain('https%3A%2F%2Fkontia.app%2Fportal%2Fabc-123');
  });

  it('genera enlace correcto cuando la cuenta esta saldada', () => {
    const mensaje = generarMensajeCobroWhatsApp(clienteEjemplo, 0, 'https://kontia.app/portal/abc-123');
    expect(mensaje).toContain('completamente saldada');
    expect(mensaje).toContain('kontia');
  });
});
