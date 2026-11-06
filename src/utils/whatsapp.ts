import { Cliente } from '../types';
import { formatearMoneda } from './calculations';

export function generarMensajeCobroWhatsApp(cliente: Cliente, saldoPendiente: number, urlPortal: string): string {
  const montoTexto = formatearMoneda(saldoPendiente);
  if (saldoPendiente <= 0) {
    return `Hola ${cliente.nombre}, te comparto tu estado de cuenta en FinanzasControl. Tu cuenta se encuentra completamente saldada ($0.00). Puedes consultar el desglose de movimientos aquí: ${urlPortal}`;
  }

  return `Hola ${cliente.nombre}, te comparto el enlace a tu estado de cuenta actualizado en FinanzasControl. Tu saldo actual pendiente es de ${montoTexto}. Puedes consultar el detalle de movimientos aquí: ${urlPortal}`;
}

export function generarEnlaceWhatsApp(cliente: Cliente, saldoPendiente: number, urlPortal: string): string {
  const mensaje = encodeURIComponent(generarMensajeCobroWhatsApp(cliente, saldoPendiente, urlPortal));
  let telefonoLimpio = (cliente.telefono || '').replace(/\D/g, '');

  // Si tiene 10 dígitos (México), anteponer código de país 52
  if (telefonoLimpio.length === 10) {
    telefonoLimpio = `52${telefonoLimpio}`;
  }

  if (telefonoLimpio) {
    return `https://wa.me/${telefonoLimpio}?text=${mensaje}`;
  }

  return `https://wa.me/?text=${mensaje}`;
}
