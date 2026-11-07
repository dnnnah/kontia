import { useState, useEffect } from 'react';
import { X, CreditCard } from 'lucide-react';
import { db } from '../db';
import { TipoTarjeta, RedPago, BancoId, Tarjeta } from '../types';
import { BANCOS_MEXICO } from '../utils/cardThemes';
import VisualCreditCard from './VisualCreditCard';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  tarjetaParaEditar?: Tarjeta | null;
  usuarioId?: number;
  onSuccess?: () => void;
}

export default function TarjetaModal({
  isOpen,
  onClose,
  tarjetaParaEditar,
  usuarioId,
  onSuccess,
}: Props) {
  const [bancoId, setBancoId] = useState<BancoId>('nu');
  const [nombreBanco, setNombreBanco] = useState('Nu México');
  const [aliasTarjeta, setAliasTarjeta] = useState('');
  const [redPago, setRedPago] = useState<RedPago>('mastercard');
  const [ultimosDigitos, setUltimosDigitos] = useState('');
  const [tipoTarjeta, setTipoTarjeta] = useState<TipoTarjeta>('credito');
  const [diaCorte, setDiaCorte] = useState<string>('15');
  const [diaLimitePago, setDiaLimitePago] = useState<string>('5');
  const [cargando, setCargando] = useState(false);

  const esEdicion = Boolean(tarjetaParaEditar && tarjetaParaEditar.id);

  useEffect(() => {
    if (tarjetaParaEditar) {
      setBancoId(tarjetaParaEditar.banco_id || 'otro');
      setNombreBanco(tarjetaParaEditar.nombre_banco || 'Otro Banco');
      setAliasTarjeta(tarjetaParaEditar.alias_tarjeta || '');
      setRedPago(tarjetaParaEditar.red_pago || 'mastercard');
      setUltimosDigitos(tarjetaParaEditar.ultimos_digitos || '');
      setTipoTarjeta(tarjetaParaEditar.tipo_tarjeta || 'credito');
      setDiaCorte(tarjetaParaEditar.dia_corte ? String(tarjetaParaEditar.dia_corte) : '15');
      setDiaLimitePago(tarjetaParaEditar.dia_limite_pago ? String(tarjetaParaEditar.dia_limite_pago) : '5');
    } else {
      setBancoId('nu');
      setNombreBanco('Nu México');
      setAliasTarjeta('');
      setRedPago('mastercard');
      setUltimosDigitos('');
      setTipoTarjeta('credito');
      setDiaCorte('15');
      setDiaLimitePago('5');
    }
  }, [tarjetaParaEditar, isOpen]);

  if (!isOpen) return null;

  function handleBancoChange(id: BancoId) {
    setBancoId(id);
    const banco = BANCOS_MEXICO[id];
    setNombreBanco(banco ? banco.nombre : '');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!nombreBanco.trim() || !aliasTarjeta.trim()) return;

    setCargando(true);
    try {
      if (esEdicion && tarjetaParaEditar?.id) {
        await db.tarjetas.update(tarjetaParaEditar.id, {
          nombre_banco: nombreBanco.trim(),
          banco_id: bancoId,
          alias_tarjeta: aliasTarjeta.trim(),
          tipo_tarjeta: tipoTarjeta,
          red_pago: redPago,
          ultimos_digitos: ultimosDigitos.trim() || undefined,
          dia_corte: diaCorte ? parseInt(diaCorte, 10) : undefined,
          dia_limite_pago: diaLimitePago ? parseInt(diaLimitePago, 10) : undefined,
        });
      } else {
        await db.tarjetas.add({
          uuid: crypto.randomUUID(),
          usuario_id: usuarioId,
          nombre_banco: nombreBanco.trim(),
          banco_id: bancoId,
          alias_tarjeta: aliasTarjeta.trim(),
          tipo_tarjeta: tipoTarjeta,
          red_pago: redPago,
          ultimos_digitos: ultimosDigitos.trim() || undefined,
          dia_corte: diaCorte ? parseInt(diaCorte, 10) : undefined,
          dia_limite_pago: diaLimitePago ? parseInt(diaLimitePago, 10) : undefined,
          fecha_creacion: new Date().toISOString(),
        });
      }
      setAliasTarjeta('');
      setUltimosDigitos('');
      onClose();
      if (onSuccess) onSuccess();
      import('../services/syncService').then(({ sincronizarConNube }) => {
        sincronizarConNube().catch(() => {});
      });
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="bg-card w-full max-w-lg rounded-3xl border border-slate-200/80 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header fijo */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-primary">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-primary leading-tight">
                {esEdicion ? 'Editar Tarjeta' : 'Configurar Tarjeta'}
              </h3>
              <p className="text-[11px] text-muted">Bancos de México, colores y ciclo de facturación</p>
            </div>
          </div>

          <button
            onClick={onClose}
            type="button"
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-muted hover:text-primary flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cuerpo scrolleable */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {/* Vista previa adaptativa */}
          <div className="max-w-[260px] sm:max-w-[280px] mx-auto drop-shadow-md">
            <VisualCreditCard
              tarjeta={{
                nombre_banco: nombreBanco,
                banco_id: bancoId,
                alias_tarjeta: aliasTarjeta || 'Mi Tarjeta',
                tipo_tarjeta: tipoTarjeta,
                red_pago: redPago,
                ultimos_digitos: ultimosDigitos,
                dia_corte: diaCorte ? parseInt(diaCorte, 10) : undefined,
                dia_limite_pago: diaLimitePago ? parseInt(diaLimitePago, 10) : undefined,
              }}
            />
          </div>

          <form id="form-tarjeta" onSubmit={handleSubmit} className="space-y-3 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-primary mb-1">Banco / Emisor *</label>
                <select
                  value={bancoId}
                  onChange={(e) => handleBancoChange(e.target.value as BancoId)}
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                >
                  {Object.values(BANCOS_MEXICO).map((b) => (
                    <option key={b.id} value={b.id}>{b.nombre}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-primary mb-1">Alias de Tarjeta *</label>
                <input
                  type="text"
                  required
                  value={aliasTarjeta}
                  onChange={(e) => setAliasTarjeta(e.target.value)}
                  placeholder="Ej. Moradita, Azul Oro"
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-primary mb-1">Red de Pago</label>
                <div className="grid grid-cols-3 gap-1">
                  {(['mastercard', 'visa', 'amex'] as RedPago[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRedPago(r)}
                      className={`py-1.5 px-1 text-[11px] font-bold rounded-lg border text-center uppercase transition ${
                        redPago === r
                          ? 'border-primary bg-primary text-white shadow-2xs'
                          : 'border-slate-200 bg-white text-muted hover:bg-slate-50'
                      }`}
                    >
                      {r === 'mastercard' ? 'Master' : r}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-primary mb-1">Últimos 4 Dígitos</label>
                <input
                  type="text"
                  maxLength={4}
                  value={ultimosDigitos}
                  onChange={(e) => setUltimosDigitos(e.target.value.replace(/\D/g, ''))}
                  placeholder="Ej. 1234"
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-mono text-center"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-primary mb-1">Tipo de Tarjeta</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTipoTarjeta('credito')}
                  className={`py-2 px-3 text-xs font-semibold rounded-xl border text-center transition ${
                    tipoTarjeta === 'credito'
                      ? 'border-primary bg-primary text-white shadow-2xs'
                      : 'border-slate-200 bg-white text-muted hover:bg-slate-50'
                  }`}
                >
                  Crédito
                </button>
                <button
                  type="button"
                  onClick={() => setTipoTarjeta('debito')}
                  className={`py-2 px-3 text-xs font-semibold rounded-xl border text-center transition ${
                    tipoTarjeta === 'debito'
                      ? 'border-primary bg-primary text-white shadow-2xs'
                      : 'border-slate-200 bg-white text-muted hover:bg-slate-50'
                  }`}
                >
                  Débito
                </button>
              </div>
            </div>

            {tipoTarjeta === 'credito' && (
              <div className="grid grid-cols-2 gap-2.5 p-3.5 bg-slate-50/80 rounded-2xl border border-slate-200/80">
                <div>
                  <label className="block text-xs font-semibold text-primary mb-1">Día de Corte (1-31)</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={diaCorte}
                    onChange={(e) => setDiaCorte(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-primary font-semibold text-center"
                  />
                  <span className="text-[10px] text-muted mt-0.5 block">Ajusta según días del mes</span>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-primary mb-1">Día Límite de Pago</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={diaLimitePago}
                    onChange={(e) => setDiaLimitePago(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-primary font-semibold text-center"
                  />
                  <span className="text-[10px] text-muted mt-0.5 block">Mes siguiente o mismo mes</span>
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Footer fijo con botones */}
        <div className="p-4 sm:p-5 border-t border-slate-100 bg-slate-50/60 flex justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-muted hover:text-primary transition"
          >
            Cancelar
          </button>
          <button
            form="form-tarjeta"
            type="submit"
            disabled={cargando}
            className="px-5 py-2 text-xs font-bold rounded-xl bg-primary text-white hover:bg-slate-800 transition disabled:opacity-50 shadow-xs"
          >
            {cargando ? 'Guardando...' : esEdicion ? 'Actualizar Tarjeta' : 'Guardar Tarjeta'}
          </button>
        </div>
      </div>
    </div>
  );
}
