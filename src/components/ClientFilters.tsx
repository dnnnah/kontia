import { Search, SlidersHorizontal, Plus, X } from 'lucide-react';
import { TipoDeuda } from '../types';

interface Props {
  busqueda: string;
  onBusquedaChange: (val: string) => void;
  filtroTipoDeuda: string;
  onFiltroTipoDeudaChange: (val: string) => void;
  filtroMontoPreset: string;
  onFiltroMontoPresetChange: (val: string) => void;
  montoMin: string;
  onMontoMinChange: (val: string) => void;
  montoMax: string;
  onMontoMaxChange: (val: string) => void;
  soloPendientes: boolean;
  onSoloPendientesChange: (val: boolean) => void;
  onLimpiarFiltros: () => void;
  hayFiltrosActivos: boolean;
  totalFiltrados: number;
  onNuevoCliente: () => void;
}

const TIPOS_DEUDA_FILTRO: (TipoDeuda | 'todos')[] = [
  'todos',
  'Préstamo personal',
  'Compra con tarjeta',
  'Servicio compartido',
  'Venta / Negocio',
  'Familiar',
  'Otro',
];

export default function ClientFilters({
  busqueda,
  onBusquedaChange,
  filtroTipoDeuda,
  onFiltroTipoDeudaChange,
  filtroMontoPreset,
  onFiltroMontoPresetChange,
  montoMin,
  onMontoMinChange,
  montoMax,
  onMontoMaxChange,
  soloPendientes,
  onSoloPendientesChange,
  onLimpiarFiltros,
  hayFiltrosActivos,
  totalFiltrados,
  onNuevoCliente,
}: Props) {
  return (
    <div className="bg-card rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-primary" />
          <h2 className="text-sm font-bold text-primary tracking-tight">
            Cartera de Clientes ({totalFiltrados})
          </h2>
        </div>

        <button
          type="button"
          onClick={onNuevoCliente}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-slate-800 transition shadow-xs self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Nuevo Cliente
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 pt-1">
        <div className="lg:col-span-4 relative">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => onBusquedaChange(e.target.value)}
            placeholder="Buscar por nombre..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary transition"
          />
        </div>

        <div className="lg:col-span-3">
          <select
            value={filtroTipoDeuda}
            onChange={(e) => onFiltroTipoDeudaChange(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-primary focus:outline-none focus:ring-2 focus:ring-primary font-medium"
          >
            {TIPOS_DEUDA_FILTRO.map((t) => (
              <option key={t} value={t}>
                {t === 'todos' ? 'Todos los tipos' : t}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3">
          <select
            value={filtroMontoPreset}
            onChange={(e) => onFiltroMontoPresetChange(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-primary focus:outline-none focus:ring-2 focus:ring-primary font-medium"
          >
            <option value="todos">Cualquier monto</option>
            <option value="1-1000">$1 - $1,000</option>
            <option value="1001-5000">$1,001 - $5,000</option>
            <option value="5001+">Más de $5,000</option>
            <option value="personalizado">Monto personalizado...</option>
          </select>
        </div>

        <div className="lg:col-span-2 flex items-center justify-between sm:justify-start gap-2 px-1">
          <label className="flex items-center gap-2 text-xs font-semibold text-primary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={soloPendientes}
              onChange={(e) => onSoloPendientesChange(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary"
            />
            Solo pendientes
          </label>

          {hayFiltrosActivos && (
            <button
              type="button"
              onClick={onLimpiarFiltros}
              className="text-[11px] font-bold text-status-danger hover:underline inline-flex items-center gap-0.5 ml-auto"
            >
              <X className="w-3 h-3" /> Limpiar
            </button>
          )}
        </div>
      </div>

      {filtroMontoPreset === 'personalizado' && (
        <div className="p-3 bg-slate-50/80 rounded-xl border border-slate-200/60 flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold text-muted text-[11px]">Rango de Adeudo ($):</span>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="0"
              placeholder="Min ($)"
              value={montoMin}
              onChange={(e) => onMontoMinChange(e.target.value)}
              className="w-24 px-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <span className="text-muted">-</span>
            <input
              type="number"
              min="0"
              placeholder="Max ($)"
              value={montoMax}
              onChange={(e) => onMontoMaxChange(e.target.value)}
              className="w-24 px-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>
      )}
    </div>
  );
}
