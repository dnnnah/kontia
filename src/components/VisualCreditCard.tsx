import { Wifi } from 'lucide-react';
import { Tarjeta, RedPago } from '../types';
import { resolverTemaTarjeta } from '../utils/cardThemes';

interface Props {
  tarjeta: Partial<Tarjeta>;
  mostrarFechas?: boolean;
  className?: string;
}

export function BadgeRedPago({ red }: { red?: RedPago }) {
  if (red === 'visa') {
    return (
      <div className="font-extrabold italic tracking-wider text-base text-white drop-shadow-sm select-none">
        VISA
      </div>
    );
  }

  if (red === 'mastercard') {
    return (
      <div className="flex items-center -space-x-2 select-none">
        <div className="w-5 h-5 rounded-full bg-[#EB001B] opacity-95" />
        <div className="w-5 h-5 rounded-full bg-[#F79E1B] opacity-90" />
      </div>
    );
  }

  if (red === 'amex') {
    return (
      <div className="bg-[#007BC1] text-white font-black text-[10px] px-1.5 py-0.5 rounded tracking-tighter uppercase select-none">
        AMEX
      </div>
    );
  }

  return (
    <div className="text-[10px] font-bold uppercase tracking-wider text-white/80 select-none">
      CARD
    </div>
  );
}

export default function VisualCreditCard({ tarjeta, mostrarFechas = true, className = '' }: Props) {
  const tema = resolverTemaTarjeta(tarjeta.banco_id, tarjeta.nombre_banco);
  const esCredito = tarjeta.tipo_tarjeta === 'credito';

  return (
    <div
      className={`relative w-full aspect-[1.586/1] rounded-2xl p-4 sm:p-5 text-white shadow-lg overflow-hidden border ${tema.borderColor} ${tema.bgGradient} flex flex-col justify-between ${className}`}
    >
      {/* Patrón de brillo sutil en el fondo */}
      <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-white/10 blur-2xl pointer-events-none" />

      {/* Top row: Banco & Tipo */}
      <div className="flex items-start justify-between relative z-10">
        <div>
          <span className="text-[10px] uppercase tracking-wider font-extrabold opacity-90 block">
            {tarjeta.nombre_banco || tema.nombre}
          </span>
          <p className="text-sm sm:text-base font-bold tracking-tight">
            {tarjeta.alias_tarjeta || 'Alias de Tarjeta'}
          </p>
        </div>

        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-black/25 backdrop-blur-xs text-white">
          {esCredito ? 'Crédito' : 'Débito'}
        </span>
      </div>

      {/* Middle row: Chip & Contactless */}
      <div className="flex items-center gap-3 relative z-10 my-1">
        <div className="w-9 h-7 rounded-md bg-gradient-to-tr from-amber-300 via-amber-200 to-yellow-100 border border-amber-400/60 shadow-inner flex flex-col justify-center gap-1 px-1.5">
          <div className="w-full h-0.5 bg-amber-500/40 rounded-full" />
          <div className="w-full h-0.5 bg-amber-500/40 rounded-full" />
        </div>
        <Wifi className="w-4 h-4 rotate-90 text-white/70" />
        {tarjeta.ultimos_digitos && (
          <span className="text-xs font-mono tracking-widest text-white/90">
            •••• {tarjeta.ultimos_digitos}
          </span>
        )}
      </div>

      {/* Bottom row: Fechas & Red (VISA / Mastercard) */}
      <div className="flex items-end justify-between relative z-10 pt-1">
        {mostrarFechas && esCredito ? (
          <div className="flex items-center gap-4 text-[10px]">
            {tarjeta.dia_corte && (
              <div>
                <span className="opacity-70 block">Corte</span>
                <span className="font-bold">Día {tarjeta.dia_corte}</span>
              </div>
            )}
            {tarjeta.dia_limite_pago && (
              <div>
                <span className="opacity-70 block">Límite pago</span>
                <span className="font-bold">Día {tarjeta.dia_limite_pago}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="text-[10px] opacity-70">Uso personal y compartido</div>
        )}

        <BadgeRedPago red={tarjeta.red_pago} />
      </div>
    </div>
  );
}
