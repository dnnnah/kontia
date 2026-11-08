import { useState, useEffect } from 'react';
import { X, CheckCircle2, CreditCard } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { MetodoPago } from '../types';
import { useAuth } from '../context/AuthContext';
import { formatearMoneda } from '../utils/calculations';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  clienteId?: number;
  saldoPendiente?: number;
  onSuccess?: () => void;
}

export default function PagoModal({
  isOpen,
  onClose,
  clienteId: clienteIdProp,
  saldoPendiente: saldoPendienteProp,
  onSuccess,
}: Props) {
  const { usuarioActual } = useAuth();

  const todosClientes = useLiveQuery(() => db.clientes.toArray(), []) || [];
  const clientes = todosClientes.filter((c) => c.usuario_id === usuarioActual?.id || !c.usuario_id);

  const todasTarjetas = useLiveQuery(() => db.tarjetas.toArray(), []) || [];
  const tarjetas = todasTarjetas.filter((t) => t.usuario_id === usuarioActual?.id || !t.usuario_id);

  const [clienteId, setClienteId] = useState<string>(clienteIdProp ? String(clienteIdProp) : '');
  const idClienteActivo = clienteId ? Number(clienteId) : clienteIdProp;

  const deudas = useLiveQuery(
    () => (idClienteActivo ? db.deudas.where('cliente_id').equals(idClienteActivo).toArray() : []),
    [idClienteActivo]
  ) || [];

  const pagosCliente = useLiveQuery(
    () => (idClienteActivo ? db.pagos.where('cliente_id').equals(idClienteActivo).toArray() : []),
    [idClienteActivo]
  ) || [];

  const [monto, setMonto] = useState('');
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('transferencia');
  const [deudaId, setDeudaId] = useState<string>('');
  const [tarjetaId, setTarjetaId] = useState<string>('');
  const [fechaPago, setFechaPago] = useState(new Date().toISOString().split('T')[0]);
  const [descripcion, setDescripcion] = useState('');
  const [cargando, setCargando] = useState(false);
  const [errorPago, setErrorPago] = useState('');

  useEffect(() => {
    if (clienteIdProp) {
      setClienteId(String(clienteIdProp));
    } else if (clientes.length > 0 && !clienteId) {
      setClienteId(String(clientes[0].id));
    }
  }, [clienteIdProp, clientes, isOpen]);

  // Detectar si la deuda seleccionada ya tenía una tarjeta registrada
  const deudaSeleccionadaObj = deudas.find((d) => d.id === Number(deudaId));
  const tarjetaVinculada = deudaSeleccionadaObj?.tarjeta_id
    ? tarjetas.find((t) => t.id === deudaSeleccionadaObj.tarjeta_id)
    : null;

  // Reflejar automáticamente la tarjeta de la deuda
  useEffect(() => {
    if (tarjetaVinculada && tarjetaVinculada.id) {
      setTarjetaId(String(tarjetaVinculada.id));
    }
  }, [deudaId, tarjetaVinculada]);

  // Calcular saldo pendiente dinámicamente si no viene en props
  const totalDeudaCalculada = deudas.reduce((acc, d) => acc + (d.monto_total || 0), 0);
  const totalPagadoCalculado = pagosCliente.reduce((acc, p) => acc + (p.monto || 0), 0);
  const saldoPendienteCalculado = Math.max(0, totalDeudaCalculada - totalPagadoCalculado);
  const saldoMostrar = saldoPendienteProp !== undefined ? saldoPendienteProp : saldoPendienteCalculado;

  // Abonos específicos a la deuda seleccionada
  const abonosDeudaSeleccionada = deudaId
    ? pagosCliente.filter((p) => p.deuda_id === Number(deudaId)).reduce((acc, p) => acc + (p.monto || 0), 0)
    : 0;

  const saldoDeudaSeleccionada = deudaSeleccionadaObj
    ? Math.max(0, deudaSeleccionadaObj.monto_total - abonosDeudaSeleccionada)
    : 0;

  // Límite estricto: no se puede abonar más de lo que se debe
  const maximoAbonable = deudaId ? saldoDeudaSeleccionada : saldoMostrar;

  const montoNum = parseFloat(monto);
  const excedeMonto = !isNaN(montoNum) && montoNum > maximoAbonable;
  const esInvalido = isNaN(montoNum) || montoNum <= 0 || excedeMonto || maximoAbonable <= 0;

  if (!isOpen) return null;

  function handleDeudaChange(idSeleccionada: string) {
    setDeudaId(idSeleccionada);
    if (idSeleccionada) {
      const deudaObj = deudas.find((d) => d.id === Number(idSeleccionada));
      if (deudaObj) {
        if (!descripcion.trim()) {
          setDescripcion(`Abono a: ${deudaObj.descripcion}`);
        }
        if (deudaObj.tarjeta_id) {
          setTarjetaId(String(deudaObj.tarjeta_id));
        }

        const abonosDeuda = pagosCliente
          .filter((p) => p.deuda_id === deudaObj.id)
          .reduce((acc, p) => acc + (p.monto || 0), 0);
        const pendienteDeuda = Math.max(0, deudaObj.monto_total - abonosDeuda);

        if (deudaObj.categoria_id) {
          db.categorias_deuda.get(deudaObj.categoria_id).then((cat) => {
            if (cat?.pago_predeterminado && (!monto || monto === '0')) {
              const sugerido = Math.min(cat.pago_predeterminado, pendienteDeuda);
              if (sugerido > 0) setMonto(sugerido.toFixed(2));
            }
          });
        }
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorPago('');
    if (!idClienteActivo) {
      setErrorPago('Por favor selecciona un cliente.');
      return;
    }

    const montoNum = parseFloat(monto);
    if (isNaN(montoNum) || montoNum <= 0) {
      setErrorPago('Por favor ingresa un monto válido mayor a 0.');
      return;
    }

    if (montoNum > maximoAbonable) {
      setErrorPago(`No se puede abonar más de lo que se debe. El monto máximo permitido es ${formatearMoneda(maximoAbonable)}.`);
      return;
    }

    setCargando(true);
    try {
      await db.pagos.add({
        uuid: crypto.randomUUID(),
        cliente_id: idClienteActivo,
        deuda_id: deudaId ? Number(deudaId) : undefined,
        monto: montoNum,
        metodo_pago: metodoPago,
        fecha_pago: fechaPago,
        descripcion: descripcion.trim() || undefined,
        fecha_creacion: new Date().toISOString(),
      });

      // P2: Eliminar conceptos una vez la cuenta esté completamente pagada
      const { purgarConceptosCuentaPagada } = await import('../db');
      await purgarConceptosCuentaPagada(idClienteActivo);

      setMonto('');
      setDeudaId('');
      setTarjetaId('');
      setDescripcion('');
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-card w-full max-w-md rounded-3xl border border-slate-200/80 shadow-2xl p-6 relative my-auto">
        <button
          onClick={onClose}
          type="button"
          className="absolute right-4 top-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-muted hover:text-primary flex items-center justify-center transition"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-status-success flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-primary">Registrar Abono / Pago</h3>
            <p className="text-xs text-muted">Abona al saldo pendiente o a una deuda vinculada</p>
          </div>
        </div>

        {/* Mostrar saldo actual si hay cliente seleccionado */}
        {saldoMostrar > 0 && (
          <div className="mb-4 p-3 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between text-xs">
            <span className="text-muted font-medium">Saldo actual por cobrar:</span>
            <span className="font-bold text-status-danger text-sm">{formatearMoneda(saldoMostrar)}</span>
          </div>
        )}

        {errorPago && (
          <div className="mb-3 p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-status-danger animate-fade-in">
            {errorPago}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Selector de Cliente si no viene predeterminado */}
          {!clienteIdProp ? (
            <div>
              <label className="block text-xs font-semibold text-primary mb-1">Cliente *</label>
              <select
                required
                value={clienteId}
                onChange={(e) => setClienteId(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Selecciona un cliente</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre} {c.telefono ? `(${c.telefono})` : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-primary">Monto a Abonar ($) *</label>
              {maximoAbonable > 0 && (
                <button
                  type="button"
                  onClick={() => setMonto(maximoAbonable.toFixed(2))}
                  className="text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2 py-0.5 rounded-lg border border-emerald-200 transition"
                >
                  Abonar saldo total ({formatearMoneda(maximoAbonable)})
                </button>
              )}
            </div>
            <input
              type="number"
              step="0.01"
              required
              max={maximoAbonable > 0 ? maximoAbonable : undefined}
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              placeholder="0.00"
              className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 font-bold ${
                excedeMonto
                  ? 'border-red-300 text-status-danger focus:ring-red-500 bg-red-50/50'
                  : 'border-slate-200 text-status-success focus:ring-primary'
              }`}
            />
            {excedeMonto && (
              <p className="text-[11px] font-semibold text-status-danger mt-1">
                No puedes abonar más de lo que se debe. El monto máximo permitido es {formatearMoneda(maximoAbonable)}.
              </p>
            )}
            {maximoAbonable <= 0 && (
              <p className="text-[11px] font-semibold text-status-success mt-1">
                Esta cuenta no tiene adeudos pendientes.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">
              Asociar a una Deuda Específica (Opcional)
            </label>
            <select
              value={deudaId}
              onChange={(e) => handleDeudaChange(e.target.value)}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white text-primary focus:outline-none focus:ring-2 focus:ring-primary font-medium"
            >
              <option value="">Abono general (sin vincular a una deuda concreta)</option>
              {deudas.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.descripcion} ({formatearMoneda(d.monto_total)} - {d.fecha_registro})
                </option>
              ))}
            </select>
          </div>

          {/* Si la deuda seleccionada ya tiene tarjeta registrada, se refleja automáticamente */}
          {tarjetaVinculada ? (
            <div className="p-3 bg-blue-50/90 border border-blue-200/90 rounded-xl flex items-center gap-2.5 text-xs text-blue-900 animate-fade-in shadow-2xs">
              <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                <CreditCard className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold block leading-tight">Tarjeta vinculada a esta deuda:</span>
                <span className="text-[11px] text-blue-700 font-medium">
                  {tarjetaVinculada.nombre_banco} • {tarjetaVinculada.alias_tarjeta}
                </span>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-primary mb-1">
                Tarjeta Asociada (Opcional)
              </label>
              <select
                value={tarjetaId}
                onChange={(e) => setTarjetaId(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white text-primary focus:outline-none focus:ring-2 focus:ring-primary font-medium"
              >
                <option value="">Ninguna tarjeta vinculada</option>
                {tarjetas.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre_banco} - {t.alias_tarjeta}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Método de Pago *</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMetodoPago('transferencia')}
                className={`py-2 px-3 text-xs font-semibold rounded-xl border text-center transition ${
                  metodoPago === 'transferencia'
                    ? 'border-primary bg-primary text-white shadow-2xs'
                    : 'border-slate-200 bg-white text-muted hover:bg-slate-50'
                }`}
              >
                Transferencia SPEI
              </button>
              <button
                type="button"
                onClick={() => setMetodoPago('efectivo')}
                className={`py-2 px-3 text-xs font-semibold rounded-xl border text-center transition ${
                  metodoPago === 'efectivo'
                    ? 'border-primary bg-primary text-white shadow-2xs'
                    : 'border-slate-200 bg-white text-muted hover:bg-slate-50'
                }`}
              >
                Efectivo
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Fecha de Pago *</label>
            <input
              type="date"
              required
              value={fechaPago}
              onChange={(e) => setFechaPago(e.target.value)}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Nota o Comprobante (Opcional)</label>
            <input
              type="text"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Ej. Transferencia SPEI folio 8912"
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-muted hover:text-primary transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={cargando || esInvalido}
              className="px-5 py-2 text-xs font-bold rounded-xl bg-status-success text-white hover:bg-emerald-700 transition disabled:opacity-50 shadow-xs"
            >
              {cargando ? 'Guardando...' : 'Registrar Abono'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
