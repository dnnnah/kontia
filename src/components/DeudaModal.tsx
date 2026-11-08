import { useState, useEffect } from 'react';
import { X, Receipt, Plus, Tag, Trash2 } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { useAuth } from '../context/AuthContext';
import { CategoriaDeuda } from '../types';
import ConfirmModal from './ConfirmModal';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  clienteId?: number;
  onSuccess?: () => void;
}

export default function DeudaModal({ isOpen, onClose, clienteId: clienteIdProp, onSuccess }: Props) {
  const { usuarioActual } = useAuth();

  const todosClientes = useLiveQuery(() => db.clientes.toArray(), []) || [];
  const clientes = todosClientes.filter((c) => c.usuario_id === usuarioActual?.id || !c.usuario_id);

  const todasCategorias = useLiveQuery(() => db.categorias_deuda.toArray(), []) || [];
  const categorias = todasCategorias.filter((c) => c.usuario_id === usuarioActual?.id || !c.usuario_id);

  const todasTarjetas = useLiveQuery(() => db.tarjetas.toArray(), []) || [];
  const tarjetas = todasTarjetas.filter((t) => t.usuario_id === usuarioActual?.id || !t.usuario_id);

  const [clienteId, setClienteId] = useState<string>(clienteIdProp ? String(clienteIdProp) : '');
  const [monto, setMonto] = useState('');
  const [categoriaId, setCategoriaId] = useState<string>('');
  const [tarjetaId, setTarjetaId] = useState<string>('');
  const [descripcion, setDescripcion] = useState('');
  const [fechaRegistro, setFechaRegistro] = useState(new Date().toISOString().split('T')[0]);
  const [fechaLimite, setFechaLimite] = useState('');
  const [cargando, setCargando] = useState(false);
  const [errorForm, setErrorForm] = useState('');

  // Estado para crear un nuevo concepto personalizado con pago predeterminado
  const [mostrandoNuevoConcepto, setMostrandoNuevoConcepto] = useState(false);
  const [nuevoConceptoTexto, setNuevoConceptoTexto] = useState('');
  const [nuevoConceptoPagoPred, setNuevoConceptoPagoPred] = useState('');

  // Estado para eliminar concepto
  const [conceptoAEliminar, setConceptoAEliminar] = useState<CategoriaDeuda | null>(null);
  const [eliminandoConcepto, setEliminandoConcepto] = useState(false);

  useEffect(() => {
    if (clienteIdProp) {
      setClienteId(String(clienteIdProp));
    } else if (clientes.length > 0 && !clienteId) {
      setClienteId(String(clientes[0].id));
    }
  }, [clienteIdProp, clientes, isOpen]);

  if (!isOpen) return null;

  async function handleCrearNuevoConcepto() {
    const texto = nuevoConceptoTexto.trim();
    if (!texto) return;

    try {
      const pagoNum = parseFloat(nuevoConceptoPagoPred);
      const nuevoId = await db.categorias_deuda.add({
        usuario_id: usuarioActual?.id,
        uuid: crypto.randomUUID(),
        nombre: texto,
        pago_predeterminado: !isNaN(pagoNum) && pagoNum > 0 ? pagoNum : undefined,
      });

      setCategoriaId(String(nuevoId));
      if (!isNaN(pagoNum) && pagoNum > 0) {
        setMonto(String(pagoNum));
      }
      setNuevoConceptoTexto('');
      setNuevoConceptoPagoPred('');
      setMostrandoNuevoConcepto(false);

      import('../services/syncService').then(({ sincronizarConNube }) => {
        sincronizarConNube().catch(() => {});
      });
    } catch (err) {
      console.error('Error al guardar nuevo concepto:', err);
    }
  }

  function handleCategoriaChange(catIdStr: string) {
    setCategoriaId(catIdStr);
    if (catIdStr) {
      const cat = categorias.find((c) => c.id === Number(catIdStr));
      if (cat?.pago_predeterminado !== undefined && cat.pago_predeterminado > 0) {
        setMonto(String(cat.pago_predeterminado));
      }
    }
  }

  async function confirmarEliminarConcepto() {
    if (!conceptoAEliminar?.id) return;
    setEliminandoConcepto(true);
    try {
      await db.categorias_deuda.delete(conceptoAEliminar.id);
      if (categoriaId === String(conceptoAEliminar.id)) {
        setCategoriaId('');
      }
      setConceptoAEliminar(null);
      import('../services/syncService').then(({ sincronizarConNube }) => {
        sincronizarConNube().catch(() => {});
      });
    } catch (err) {
      console.error('Error al eliminar concepto:', err);
    } finally {
      setEliminandoConcepto(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorForm('');
    const idCliNum = clienteId ? Number(clienteId) : clienteIdProp;
    if (!idCliNum) {
      setErrorForm('Por favor selecciona un cliente para asignar el cargo.');
      return;
    }

    const montoNum = parseFloat(monto);
    if (isNaN(montoNum) || montoNum <= 0) {
      setErrorForm('Por favor ingresa un monto válido mayor a 0.');
      return;
    }

    const catObj = categorias.find((c) => c.id === Number(categoriaId));
    const descFinal = descripcion.trim() || catObj?.nombre || 'Cargo';

    setCargando(true);
    try {
      await db.deudas.add({
        uuid: crypto.randomUUID(),
        cliente_id: idCliNum,
        monto_total: montoNum,
        categoria_id: categoriaId ? Number(categoriaId) : undefined,
        tarjeta_id: tarjetaId ? Number(tarjetaId) : undefined,
        descripcion: descFinal,
        fecha_registro: fechaRegistro,
        fecha_limite_pago: fechaLimite || undefined,
        fecha_creacion: new Date().toISOString(),
      });

      setMonto('');
      setDescripcion('');
      setFechaLimite('');
      onClose();
      if (onSuccess) onSuccess();

      import('../services/syncService').then(({ sincronizarConNube }) => {
        sincronizarConNube().catch(() => {});
      });
    } finally {
      setCargando(false);
    }
  }

  const categoriaSeleccionada = categorias.find((c) => c.id === Number(categoriaId));

  return (
    <>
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
            <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center text-status-danger">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-primary">Registrar Cargo / Deuda</h3>
              <p className="text-xs text-muted">Añade un nuevo concepto de cobro vinculado al cliente</p>
            </div>
          </div>

          {errorForm && (
            <div className="mb-3 p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-status-danger">
              {errorForm}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Selector de Cliente (si no viene fijo de la pantalla de detalle) */}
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
              <label className="block text-xs font-semibold text-primary mb-1">Monto Total ($) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-bold text-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-primary mb-1">
                Descripción / Detalle (Opcional)
              </label>
              <input
                type="text"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Ej. Cena compartida, préstamo, gasolina..."
                className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
              />
            </div>

            {/* Categoría / Concepto Personal */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-primary flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5 text-muted" />
                  <span>Tipo de Concepto (Personal)</span>
                </label>
                <button
                  type="button"
                  onClick={() => setMostrandoNuevoConcepto(!mostrandoNuevoConcepto)}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-800 transition flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" />
                  <span>{mostrandoNuevoConcepto ? 'Cancelar' : 'Nuevo concepto'}</span>
                </button>
              </div>

              {mostrandoNuevoConcepto ? (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl mb-2.5 space-y-2">
                  <div>
                    <label className="block text-[10px] font-bold text-muted uppercase mb-1">
                      Nombre del Concepto *
                    </label>
                    <input
                      type="text"
                      value={nuevoConceptoTexto}
                      onChange={(e) => setNuevoConceptoTexto(e.target.value)}
                      placeholder="Ej. Renta mensual, Streaming, Gasolina..."
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-muted uppercase mb-1">
                      Pago Predeterminado ($) (Opcional)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={nuevoConceptoPagoPred}
                      onChange={(e) => setNuevoConceptoPagoPred(e.target.value)}
                      placeholder="Ej. 250.00"
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-primary font-bold text-status-success"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMostrandoNuevoConcepto(false);
                        setNuevoConceptoTexto('');
                        setNuevoConceptoPagoPred('');
                      }}
                      className="px-2.5 py-1 text-xs text-muted hover:text-primary transition"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleCrearNuevoConcepto}
                      className="px-3 py-1 text-xs font-bold rounded-lg bg-primary text-white hover:bg-slate-800 transition shadow-2xs"
                    >
                      Guardar Concepto
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="flex items-center gap-2">
                <select
                  value={categoriaId}
                  onChange={(e) => handleCategoriaChange(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">Sin concepto específico</option>
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre} {c.pago_predeterminado ? `(Pago sugerido: $${c.pago_predeterminado.toFixed(2)})` : ''}
                    </option>
                  ))}
                </select>

                {categoriaSeleccionada && (
                  <button
                    type="button"
                    onClick={() => setConceptoAEliminar(categoriaSeleccionada)}
                    className="p-2 rounded-xl border border-slate-200 hover:border-red-200 hover:bg-red-50 text-slate-400 hover:text-status-danger transition shrink-0"
                    title="Eliminar este concepto"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Tarjeta vinculada (opcional) */}
            <div>
              <label className="block text-xs font-semibold text-primary mb-1">
                Tarjeta Bancaria Asociada (Opcional)
              </label>
              <select
                value={tarjetaId}
                onChange={(e) => setTarjetaId(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Ninguna tarjeta vinculada</option>
                {tarjetas.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre_banco} - {t.alias_tarjeta}
                  </option>
                ))}
              </select>
              <span className="text-[10px] text-muted mt-0.5 block">
                Si se pagó con tarjeta de crédito, se reflejará en el corte y en los abonos.
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-primary mb-1">Fecha Registro</label>
                <input
                  type="date"
                  required
                  value={fechaRegistro}
                  onChange={(e) => setFechaRegistro(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-primary mb-1">Fecha Límite Pago</label>
                <input
                  type="date"
                  value={fechaLimite}
                  onChange={(e) => setFechaLimite(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                />
              </div>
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
                disabled={cargando}
                className="px-5 py-2 text-xs font-bold rounded-xl bg-status-danger text-white hover:bg-red-700 transition disabled:opacity-50 shadow-xs"
              >
                {cargando ? 'Guardando...' : 'Guardar Deuda'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(conceptoAEliminar)}
        onClose={() => setConceptoAEliminar(null)}
        onConfirm={confirmarEliminarConcepto}
        cargando={eliminandoConcepto}
        titulo="Eliminar Concepto"
        mensaje={`¿Estás seguro de eliminar el concepto "${conceptoAEliminar?.nombre}"?\n\nDejará de aparecer en la lista de opciones para nuevos cargos.`}
        textoConfirmar="Eliminar Concepto"
        variante="peligro"
      />
    </>
  );
}
