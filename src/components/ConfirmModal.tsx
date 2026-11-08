import { AlertTriangle, Trash2, X } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  titulo: string;
  mensaje: string;
  textoConfirmar?: string;
  textoCancelar?: string;
  variante?: 'peligro' | 'advertencia' | 'primario';
  cargando?: boolean;
}

export default function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  titulo,
  mensaje,
  textoConfirmar = 'Confirmar',
  textoCancelar = 'Cancelar',
  variante = 'peligro',
  cargando = false,
}: Props) {
  if (!isOpen) return null;

  const esPeligro = variante === 'peligro';
  const esAdvertencia = variante === 'advertencia';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto animate-fade-in">
      <div className="bg-card w-full max-w-sm rounded-3xl border border-slate-200/80 shadow-2xl p-6 relative my-auto space-y-4">
        <button
          onClick={onClose}
          type="button"
          disabled={cargando}
          className="absolute right-4 top-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-muted hover:text-primary flex items-center justify-center transition disabled:opacity-50"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              esPeligro
                ? 'bg-red-50 text-status-danger'
                : esAdvertencia
                ? 'bg-amber-50 text-amber-600'
                : 'bg-slate-100 text-primary'
            }`}
          >
            {esPeligro ? <Trash2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
          </div>
          <div>
            <h3 className="text-sm font-bold text-primary leading-tight">{titulo}</h3>
            <span className="text-[11px] text-muted">Confirmación requerida</span>
          </div>
        </div>

        <p className="text-xs text-muted leading-relaxed whitespace-pre-line">{mensaje}</p>

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={cargando}
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:text-primary hover:bg-slate-100 transition disabled:opacity-50"
          >
            {textoCancelar}
          </button>
          <button
            type="button"
            disabled={cargando}
            onClick={onConfirm}
            className={`px-4 py-2 text-xs font-bold rounded-xl text-white transition shadow-xs disabled:opacity-50 flex items-center gap-1.5 ${
              esPeligro
                ? 'bg-status-danger hover:bg-red-700'
                : esAdvertencia
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-primary hover:bg-slate-800'
            }`}
          >
            {cargando ? 'Procesando...' : textoConfirmar}
          </button>
        </div>
      </div>
    </div>
  );
}
