import { BancoId, RedPago } from '../types';

export interface CardTheme {
  id: BancoId;
  nombre: string;
  bgGradient: string;
  textColor: string;
  chipColor: string;
  accentColor: string;
  borderColor: string;
}

export const BANCOS_MEXICO: Record<BancoId, CardTheme> = {
  nu: {
    id: 'nu',
    nombre: 'Nu México',
    bgGradient: 'bg-gradient-to-tr from-[#5B0794] via-[#820AD1] to-[#9A19EB]',
    textColor: 'text-white',
    chipColor: 'bg-amber-200/90 text-amber-900',
    accentColor: '#820AD1',
    borderColor: 'border-purple-400/40',
  },
  bbva: {
    id: 'bbva',
    nombre: 'BBVA México',
    bgGradient: 'bg-gradient-to-tr from-[#002A54] via-[#004481] to-[#1464A5]',
    textColor: 'text-white',
    chipColor: 'bg-amber-100/90 text-amber-900',
    accentColor: '#004481',
    borderColor: 'border-blue-400/40',
  },
  santander: {
    id: 'santander',
    nombre: 'Santander',
    bgGradient: 'bg-gradient-to-tr from-[#990000] via-[#EC0000] to-[#FF3333]',
    textColor: 'text-white',
    chipColor: 'bg-amber-100/90 text-amber-900',
    accentColor: '#EC0000',
    borderColor: 'border-red-400/40',
  },
  citibanamex: {
    id: 'citibanamex',
    nombre: 'Citibanamex',
    bgGradient: 'bg-gradient-to-tr from-[#00173D] via-[#002D72] to-[#056DAE]',
    textColor: 'text-white',
    chipColor: 'bg-amber-200/90 text-amber-900',
    accentColor: '#002D72',
    borderColor: 'border-sky-400/40',
  },
  banorte: {
    id: 'banorte',
    nombre: 'Banorte',
    bgGradient: 'bg-gradient-to-tr from-[#800010] via-[#EB0029] to-[#FF2E4C]',
    textColor: 'text-white',
    chipColor: 'bg-amber-100/90 text-amber-900',
    accentColor: '#EB0029',
    borderColor: 'border-rose-400/40',
  },
  heybanco: {
    id: 'heybanco',
    nombre: 'Hey Banco',
    bgGradient: 'bg-gradient-to-tr from-[#0A0A0A] via-[#1A1A1A] to-[#2E2E2E]',
    textColor: 'text-amber-400',
    chipColor: 'bg-amber-400 text-black',
    accentColor: '#F59E0B',
    borderColor: 'border-amber-500/50',
  },
  mercadopago: {
    id: 'mercadopago',
    nombre: 'Mercado Pago',
    bgGradient: 'bg-gradient-to-tr from-[#005CB9] via-[#0088FF] to-[#40B4FF]',
    textColor: 'text-white',
    chipColor: 'bg-white/90 text-slate-800',
    accentColor: '#0088FF',
    borderColor: 'border-cyan-300/40',
  },
  hsbc: {
    id: 'hsbc',
    nombre: 'HSBC México',
    bgGradient: 'bg-gradient-to-tr from-[#700008] via-[#DB0011] to-[#FF2A3A]',
    textColor: 'text-white',
    chipColor: 'bg-amber-100/90 text-amber-900',
    accentColor: '#DB0011',
    borderColor: 'border-red-400/40',
  },
  otro: {
    id: 'otro',
    nombre: 'Otro Banco',
    bgGradient: 'bg-gradient-to-tr from-[#0F172A] via-[#1E293B] to-[#334155]',
    textColor: 'text-white',
    chipColor: 'bg-amber-200/90 text-amber-900',
    accentColor: '#0F172A',
    borderColor: 'border-slate-500/40',
  },
};

export function resolverTemaTarjeta(bancoId?: BancoId, nombreBanco?: string): CardTheme {
  if (bancoId && BANCOS_MEXICO[bancoId]) {
    return BANCOS_MEXICO[bancoId];
  }
  const nombre = (nombreBanco || '').toLowerCase();
  if (nombre.includes('nu')) return BANCOS_MEXICO.nu;
  if (nombre.includes('bbva') || nombre.includes('bancomer')) return BANCOS_MEXICO.bbva;
  if (nombre.includes('santander')) return BANCOS_MEXICO.santander;
  if (nombre.includes('citibanamex') || nombre.includes('banamex') || nombre.includes('citi')) return BANCOS_MEXICO.citibanamex;
  if (nombre.includes('banorte') || nombre.includes('ixe')) return BANCOS_MEXICO.banorte;
  if (nombre.includes('hey')) return BANCOS_MEXICO.heybanco;
  if (nombre.includes('mercado') || nombre.includes('mp')) return BANCOS_MEXICO.mercadopago;
  if (nombre.includes('hsbc')) return BANCOS_MEXICO.hsbc;
  return BANCOS_MEXICO.otro;
}
