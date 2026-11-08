import { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  Share2,
  Phone,
  Plus,
  Trash2,
  Receipt,
  CreditCard,
  Banknote,
  MessageCircle,
  Pencil,
  ExternalLink,
  Globe,
  RefreshCw,
} from 'lucide-react';
import { db } from '../db';
import {
  eliminarClienteCompleto,
  eliminarDeudaLocal,
  eliminarPagoLocal,
  regenerarTokenCompartirCliente,
} from '../services/syncService';
import { calcularSaldoCliente, formatearMoneda } from '../utils/calculations';
import { resolverTemaTarjeta } from '../utils/cardThemes';
import { generarEnlaceWhatsApp } from '../utils/whatsapp';
import { BadgeRedPago } from '../components/VisualCreditCard';
import DeudaModal from '../components/DeudaModal';
import PagoModal from '../components/PagoModal';
import ClienteModal from '../components/ClienteModal';
import ConfirmModal from '../components/ConfirmModal';

export default function ClienteDetalleView() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const clienteId = parseInt(id || '0', 10);

  const cliente = useLiveQuery(() => db.clientes.get(clienteId), [clienteId]);
  const deudas = useLiveQuery(() => db.deudas.where('cliente_id').equals(clienteId).toArray(), [clienteId]) || [];
  const pagos = useLiveQuery(() => db.pagos.where('cliente_id').equals(clienteId).toArray(), [clienteId]) || [];
  const categorias = useLiveQuery(() => db.categorias_deuda.toArray(), []) || [];
  const tarjetas = useLiveQuery(() => db.tarjetas.toArray(), []) || [];

  const [modalDeudaOpen, setModalDeudaOpen] = useState(false);
  const [modalPagoOpen, setModalPagoOpen] = useState(false);
  const [modalEditarOpen, setModalEditarOpen] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [renovandoToken, setRenovandoToken] = useState(false);
  const [tokenRenovadoMsg, setTokenRenovadoMsg] = useState(false);

  // Modales de confirmación para eliminar o regenerar
  const [modalEliminarClienteOpen, setModalEliminarClienteOpen] = useState(false);
  const [eliminandoCliente, setEliminandoCliente] = useState(false);
  const [deudaAEliminarId, setDeudaAEliminarId] = useState<number | null>(null);
  const [pagoAEliminarId, setPagoAEliminarId] = useState<number | null>(null);
  const [modalRegenerarTokenOpen, setModalRegenerarTokenOpen] = useState(false);

  if (!cliente) {
    return (
      <div className="bg-card p-8 rounded-2xl border border-border text-center text-muted shadow-xs">
        <p className="text-sm">Cliente no encontrado o cargando...</p>
        <Link to="/" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary underline">
          <ArrowLeft className="w-3.5 h-3.5" /> Volver al Dashboard
        </Link>
      </div>
    );
  }

  const resumen = calcularSaldoCliente(deudas, pagos);
  const tipoDeuda = cliente.tipo_deuda || cliente.tipo_cliente || 'Préstamo personal';
  const urlPortal = `${window.location.origin}/portal/${cliente.token_compartir}`;
  const enlaceWhatsApp = generarEnlaceWhatsApp(cliente, resumen.saldoPendiente, urlPortal);

  function handleCopiarLink() {
    navigator.clipboard.writeText(urlPortal);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
  }

  // P1-5: Revocación y renovación de token del portal
  async function confirmarRegenerarToken() {
    setRenovandoToken(true);
    setModalRegenerarTokenOpen(false);
    try {
      await regenerarTokenCompartirCliente(clienteId);
      setTokenRenovadoMsg(true);
      setTimeout(() => setTokenRenovadoMsg(false), 3500);
    } finally {
      setRenovandoToken(false);
    }
  }

  // P1-6: Eliminación con registro en cola de eliminaciones offline para sincronización
  async function confirmarEliminarDeuda() {
    if (!deudaAEliminarId) return;
    try {
      await eliminarDeudaLocal(deudaAEliminarId);
      setDeudaAEliminarId(null);
    } catch (err) {
      console.error(err);
    }
  }

  // P1-6: Eliminación de pago con registro en cola de eliminaciones offline
  async function confirmarEliminarPago() {
    if (!pagoAEliminarId) return;
    try {
      await eliminarPagoLocal(pagoAEliminarId);
      setPagoAEliminarId(null);
    } catch (err) {
      console.error(err);
    }
  }

  async function confirmarEliminarCliente() {
    setEliminandoCliente(true);
    try {
      await eliminarClienteCompleto(clienteId);
      setModalEliminarClienteOpen(false);
      navigate('/');
    } finally {
      setEliminandoCliente(false);
    }
  }

  // Movimientos combinados cronológicos
  const movimientos = [
    ...deudas.map((d) => ({ ...d, tipoMov: 'deuda' as const, fecha: d.fecha_registro })),
    ...pagos.map((p) => ({ ...p, tipoMov: 'pago' as const, fecha: p.fecha_pago })),
  ].sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

  return (
    <div className="space-y-6">
      {/* Botón Volver */}
      <div className="flex items-center justify-between">
        <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-bold text-muted hover:text-primary transition">
          <ArrowLeft className="w-4 h-4" /> Volver al Dashboard
        </Link>
        <span
          className={`px-3 py-1 rounded-full text-xs font-bold ${
            resumen.estaSaldada
              ? 'bg-emerald-50 text-status-success border border-emerald-200/60'
              : 'bg-red-50 text-status-danger border border-red-200/60'
          }`}
        >
          {resumen.estaSaldada ? 'Cuenta Saldada' : 'Saldo Pendiente'}
        </span>
      </div>

      {/* Tarjeta de Información del Cliente */}
      <section className="bg-card rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-extrabold text-primary tracking-tight">{cliente.nombre}</h1>
              <button
                type="button"
                onClick={() => setModalEditarOpen(true)}
                title="Editar cliente"
                className="p-1 rounded-lg text-muted hover:text-primary hover:bg-slate-100 transition"
              >
                <Pencil className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted mt-1.5">
              <span className="px-2.5 py-0.5 rounded-md bg-slate-100 font-bold text-slate-700">
                Tipo: {tipoDeuda}
              </span>
              {cliente.telefono && (
                <span className="flex items-center gap-1 font-medium">
                  <Phone className="w-3.5 h-3.5" /> {cliente.telefono}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopiarLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-primary hover:bg-slate-50 transition shadow-2xs"
            >
              <Share2 className="w-4 h-4 text-primary" />
              <span>{copiado ? '¡Enlace Copiado!' : 'Copiar Enlace'}</span>
            </button>

            <a
              href={enlaceWhatsApp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition shadow-xs"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={() => setModalEliminarClienteOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 text-xs font-bold text-status-danger hover:bg-red-50 transition shadow-2xs cursor-pointer"
              title="Eliminar este cliente"
            >
              <Trash2 className="w-4 h-4" />
              <span>Eliminar</span>
            </button>
          </div>
        </div>

        {/* Enlace destacado del portal del cliente con opción de revocación/renovación (P1-5) */}
        <div className="space-y-2">
          <div className="p-3 bg-slate-50/90 border border-slate-200/80 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Globe className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="font-mono text-xs text-slate-700 truncate select-all" title={urlPortal}>
                {urlPortal}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopiarLink}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-primary transition shadow-2xs"
              >
                {copiado ? '¡Copiado!' : 'Copiar'}
              </button>
              <button
                type="button"
                onClick={() => setModalRegenerarTokenOpen(true)}
                disabled={renovandoToken}
                className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-bold text-amber-900 transition flex items-center gap-1.5 shadow-2xs disabled:opacity-50"
                title="Revoca el enlace anterior y genera un nuevo token privado"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${renovandoToken ? 'animate-spin' : ''}`} />
                <span>{renovandoToken ? 'Revocando...' : 'Revocar / Renovar'}</span>
              </button>
              <a
                href={urlPortal}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200/60 font-bold text-xs transition"
                title="Abrir portal del cliente"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir</span>
              </a>
            </div>
          </div>

          {tokenRenovadoMsg && (
            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs font-semibold text-amber-900 animate-fade-in flex items-center gap-2">
              <span>El enlace anterior ha sido revocado de inmediato. El nuevo enlace ya está activo.</span>
            </div>
          )}
        </div>

        {/* Resumen Financiero */}
        <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-100 text-center">
          <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/60">
            <span className="block text-[11px] font-medium text-muted">Deuda Histórica</span>
            <span className="text-lg sm:text-xl font-extrabold text-primary">{formatearMoneda(resumen.totalDeuda)}</span>
          </div>
          <div className="bg-emerald-50/80 p-3.5 rounded-xl border border-emerald-100">
            <span className="block text-[11px] font-medium text-emerald-800">Total Abonado</span>
            <span className="text-lg sm:text-xl font-extrabold text-status-success">{formatearMoneda(resumen.totalPagado)}</span>
          </div>
          <div className="bg-red-50/80 p-3.5 rounded-xl border border-red-100">
            <span className="block text-[11px] font-medium text-red-800">Saldo Pendiente</span>
            <span className="text-lg sm:text-xl font-extrabold text-status-danger">{formatearMoneda(resumen.saldoPendiente)}</span>
          </div>
        </div>

        {/* Acciones Rápidas */}
        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setModalDeudaOpen(true)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-status-danger text-white text-xs font-bold hover:bg-red-700 transition shadow-xs"
          >
            <Plus className="w-4 h-4" /> Registrar Cargo / Deuda
          </button>
          <button
            type="button"
            onClick={() => setModalPagoOpen(true)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-status-success text-white text-xs font-bold hover:bg-emerald-700 transition shadow-xs"
          >
            <Plus className="w-4 h-4" /> Registrar Abono
          </button>
        </div>
      </section>

      {/* Historial Cronológico de Movimientos */}
      <section className="bg-card rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4">
        <h2 className="text-sm font-bold text-primary tracking-tight">Historial de Movimientos ({movimientos.length})</h2>

        {movimientos.length === 0 ? (
          <p className="text-xs text-muted text-center py-8">No hay cargos ni abonos registrados para este cliente.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {movimientos.map((m) => {
              const esDeuda = m.tipoMov === 'deuda';
              const categoria = esDeuda ? categorias.find((c) => c.id === (m as any).categoria_id)?.nombre : null;
              const tarjeta = esDeuda ? tarjetas.find((t) => t.id === (m as any).tarjeta_id) : null;
              const metodo = !esDeuda ? (m as any).metodo_pago : null;
              const temaTarjeta = tarjeta ? resolverTemaTarjeta(tarjeta.banco_id, tarjeta.nombre_banco) : null;

              // Deuda asociada si este movimiento es un pago
              const deudaAsociada = !esDeuda && (m as any).deuda_id
                ? deudas.find((d) => d.id === (m as any).deuda_id)
                : null;

              // Si es deuda, calcular abonos específicos asignados
              const abonosAsociados = esDeuda
                ? pagos.filter((p) => p.deuda_id === m.id).reduce((acc, p) => acc + (p.monto || 0), 0)
                : 0;

              return (
                <div key={`${m.tipoMov}-${m.id}`} className="py-3.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${
                        esDeuda ? 'bg-red-50 text-status-danger' : 'bg-emerald-50 text-status-success'
                      }`}
                    >
                      {esDeuda ? <Receipt className="w-4 h-4" /> : <Banknote className="w-4 h-4" />}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-bold text-primary text-xs">
                          {esDeuda ? (m as any).descripcion : `Abono recibido (${metodo})`}
                        </p>
                        {deudaAsociada && (
                          <span className="bg-emerald-50 text-status-success font-bold px-2 py-0.5 rounded text-[10px] border border-emerald-200/60">
                            Abono a: {deudaAsociada.descripcion}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-muted text-[11px] mt-1">
                        <span className="font-medium">{m.fecha}</span>
                        {categoria && <span className="bg-slate-100 px-2 py-0.5 rounded text-[10px] font-semibold">{categoria}</span>}
                        {tarjeta && temaTarjeta && (
                          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-bold text-white ${temaTarjeta.bgGradient}`}>
                            <CreditCard className="w-3 h-3" />
                            <span>{tarjeta.nombre_banco}</span>
                            <BadgeRedPago red={tarjeta.red_pago} />
                          </span>
                        )}
                        {esDeuda && abonosAsociados > 0 && (
                          <span className="text-status-success font-semibold">
                            (Abonado: {formatearMoneda(abonosAsociados)})
                          </span>
                        )}
                        {!esDeuda && (m as any).descripcion && !deudaAsociada && (
                          <span>• {(m as any).descripcion}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className={`font-bold text-sm ${esDeuda ? 'text-status-danger' : 'text-status-success'}`}>
                      {esDeuda ? '+' : '-'}{formatearMoneda(esDeuda ? (m as any).monto_total : (m as any).monto)}
                    </span>
                    <button
                      type="button"
                      onClick={() => esDeuda ? setDeudaAEliminarId(m.id || null) : setPagoAEliminarId(m.id || null)}
                      className="text-muted hover:text-status-danger transition p-1"
                      title={esDeuda ? 'Eliminar cargo' : 'Eliminar abono'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modales */}
      <DeudaModal isOpen={modalDeudaOpen} onClose={() => setModalDeudaOpen(false)} clienteId={clienteId} />
      <PagoModal isOpen={modalPagoOpen} onClose={() => setModalPagoOpen(false)} clienteId={clienteId} saldoPendiente={resumen.saldoPendiente} />
      <ClienteModal
        isOpen={modalEditarOpen}
        clienteParaEditar={cliente}
        onClose={() => setModalEditarOpen(false)}
      />

      <ConfirmModal
        isOpen={modalEliminarClienteOpen}
        onClose={() => setModalEliminarClienteOpen(false)}
        onConfirm={confirmarEliminarCliente}
        cargando={eliminandoCliente}
        titulo="Eliminar Cliente"
        mensaje={`¿Estás seguro de eliminar a ${cliente.nombre}?\n\nEsta acción eliminará permanentemente al cliente con todas sus deudas y abonos asociados tanto localmente como en la nube.`}
        textoConfirmar="Eliminar Cliente"
        variante="peligro"
      />

      <ConfirmModal
        isOpen={Boolean(deudaAEliminarId)}
        onClose={() => setDeudaAEliminarId(null)}
        onConfirm={confirmarEliminarDeuda}
        titulo="Eliminar Cargo"
        mensaje="¿Estás seguro de eliminar este cargo registrado para el cliente?"
        textoConfirmar="Eliminar Cargo"
        variante="peligro"
      />

      <ConfirmModal
        isOpen={Boolean(pagoAEliminarId)}
        onClose={() => setPagoAEliminarId(null)}
        onConfirm={confirmarEliminarPago}
        titulo="Eliminar Abono"
        mensaje="¿Estás seguro de eliminar este abono registrado para el cliente?"
        textoConfirmar="Eliminar Abono"
        variante="peligro"
      />

      <ConfirmModal
        isOpen={modalRegenerarTokenOpen}
        onClose={() => setModalRegenerarTokenOpen(false)}
        onConfirm={confirmarRegenerarToken}
        cargando={renovandoToken}
        titulo="Revocar y Renovar Enlace"
        mensaje="¿Deseas revocar el enlace actual y generar uno nuevo?\n\nEl enlace anterior dejará de funcionar inmediatamente tanto en este dispositivo como en la nube."
        textoConfirmar="Revocar y Renovar"
        variante="advertencia"
      />
    </div>
  );
}
