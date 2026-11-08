import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router-dom';
import {
  Users,
  ArrowUpRight,
  ArrowDownLeft,
  Wallet,
  AlertTriangle,
  Share2,
  Phone,
  CreditCard,
  MessageCircle,
  Pencil,
  Banknote,
  ArrowLeftRight,
  ExternalLink,
  Globe,
  Plus,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import { db } from '../db';
import { Cliente } from '../types';
import { useAuth } from '../context/AuthContext';
import { eliminarClienteCompleto } from '../services/syncService';
import {
  calcularSaldoCliente,
  calcularMetricasDashboard,
  formatearMoneda,
  calcularDesgloseMetodosPago,
} from '../utils/calculations';
import { resolverTemaTarjeta } from '../utils/cardThemes';
import { generarEnlaceWhatsApp } from '../utils/whatsapp';
import { calcularCicloTarjeta } from '../utils/cardBilling';
import ClienteModal from '../components/ClienteModal';
import DeudaModal from '../components/DeudaModal';
import PagoModal from '../components/PagoModal';
import DashboardCharts from '../components/DashboardCharts';
import ClientFilters from '../components/ClientFilters';
import ConfirmModal from '../components/ConfirmModal';

export default function DashboardView() {
  const navigate = useNavigate();
  const { usuarioActual } = useAuth();

  const todosClientes = useLiveQuery(() => db.clientes.toArray(), []) || [];
  const clientes = todosClientes.filter((c) => c.usuario_id === usuarioActual?.id || !c.usuario_id);

  const clienteIdsSet = new Set(clientes.map((c) => c.id).filter(Boolean));

  const todasDeudas = useLiveQuery(() => db.deudas.toArray(), []) || [];
  const deudas = todasDeudas.filter((d) => clienteIdsSet.has(d.cliente_id));

  const todosPagos = useLiveQuery(() => db.pagos.toArray(), []) || [];
  const pagos = todosPagos.filter((p) => clienteIdsSet.has(p.cliente_id));

  const todasTarjetas = useLiveQuery(() => db.tarjetas.toArray(), []) || [];
  const tarjetas = todasTarjetas.filter((t) => t.usuario_id === usuarioActual?.id || !t.usuario_id);

  const [modalClienteOpen, setModalClienteOpen] = useState(false);
  const [clienteParaEditar, setClienteParaEditar] = useState<Cliente | null>(null);
  const [modalDeudaOpen, setModalDeudaOpen] = useState(false);
  const [modalPagoOpen, setModalPagoOpen] = useState(false);
  const [clienteSeleccionadoId, setClienteSeleccionadoId] = useState<number | null>(null);

  const [busqueda, setBusqueda] = useState('');
  const [soloPendientes, setSoloPendientes] = useState(false);
  const [filtroTipoDeuda, setFiltroTipoDeuda] = useState<string>('todos');
  const [filtroMontoPreset, setFiltroMontoPreset] = useState<string>('todos');
  const [montoMin, setMontoMin] = useState<string>('');
  const [montoMax, setMontoMax] = useState<string>('');
  const [copiadoId, setCopiadoId] = useState<number | null>(null);

  const metricas = calcularMetricasDashboard(clientes.length, deudas, pagos);
  const desgloseMetodos = calcularDesgloseMetodosPago(pagos);

  const categoriasDb = useLiveQuery(() => db.categorias_deuda.toArray(), []) || [];
  const tiposDisponibles = Array.from(
    new Set([
      ...categoriasDb.map((c) => c.nombre),
      ...clientes.map((c) => c.tipo_deuda || c.tipo_cliente || '').filter(Boolean),
    ])
  ).filter(Boolean);

  const tarjetasAlerta = tarjetas
    .filter((t) => t.tipo_tarjeta === 'credito' && t.dia_corte)
    .map((t) => ({ tarjeta: t, ciclo: calcularCicloTarjeta(t.dia_corte!, t.dia_limite_pago) }))
    .filter(({ ciclo }) => ciclo.alertaCorte || ciclo.alertaPago);

  const clientesConResumen = clientes.map((c) => {
    const deudasCliente = deudas.filter((d) => d.cliente_id === c.id);
    const pagosCliente = pagos.filter((p) => p.cliente_id === c.id);
    return { ...c, resumen: calcularSaldoCliente(deudasCliente, pagosCliente) };
  });

  const clientesFiltrados = clientesConResumen.filter((c) => {
    const tipo = c.tipo_deuda || c.tipo_cliente || 'Otro';
    const saldo = c.resumen.saldoPendiente;
    if (soloPendientes && c.resumen.estaSaldada) return false;
    if (filtroTipoDeuda !== 'todos' && tipo !== filtroTipoDeuda) return false;
    if (filtroMontoPreset === '1-1000' && (saldo <= 0 || saldo > 1000)) return false;
    if (filtroMontoPreset === '1001-5000' && (saldo <= 1000 || saldo > 5000)) return false;
    if (filtroMontoPreset === '5001+' && saldo <= 5000) return false;
    if (filtroMontoPreset === 'personalizado') {
      const min = parseFloat(montoMin);
      const max = parseFloat(montoMax);
      if (!isNaN(min) && saldo < min) return false;
      if (!isNaN(max) && saldo > max) return false;
    }
    if (busqueda.trim() && !c.nombre.toLowerCase().includes(busqueda.toLowerCase())) return false;
    return true;
  });

  function handleCopiarLink(cliente: Cliente) {
    const url = `${window.location.origin}/portal/${cliente.token_compartir}`;
    navigator.clipboard.writeText(url);
    if (cliente.id) {
      setCopiadoId(cliente.id);
      setTimeout(() => setCopiadoId(null), 2500);
    }
  }

  const [clienteAEliminar, setClienteAEliminar] = useState<Cliente | null>(null);
  const [eliminandoCliente, setEliminandoCliente] = useState(false);

  async function confirmarEliminarCliente() {
    if (!clienteAEliminar?.id) return;
    setEliminandoCliente(true);
    try {
      await eliminarClienteCompleto(clienteAEliminar.id);
      setClienteAEliminar(null);
    } finally {
      setEliminandoCliente(false);
    }
  }

  function handleEliminarCliente(c: Cliente) {
    if (!c.id) return;
    setClienteAEliminar(c);
  }

  function limpiarFiltros() {
    setBusqueda('');
    setSoloPendientes(false);
    setFiltroTipoDeuda('todos');
    setFiltroMontoPreset('todos');
    setMontoMin('');
    setMontoMax('');
  }

  const hayFiltrosActivos =
    busqueda.trim() !== '' || soloPendientes || filtroTipoDeuda !== 'todos' || filtroMontoPreset !== 'todos';

  return (
    <div className="space-y-8">
      {/* 1. PRIMERO: RESUMEN FINANCIERO Y ALERTAS DE TARJETAS */}
      <section className="space-y-4">
        {tarjetasAlerta.length > 0 && (
          <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200/80 rounded-2xl p-4 shadow-xs">
            <div className="flex items-center gap-2 text-amber-800 font-bold text-xs uppercase tracking-wider mb-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Fechas de corte y límite de pago próximas</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {tarjetasAlerta.map(({ tarjeta: t, ciclo }) => {
                const tema = resolverTemaTarjeta(t.banco_id, t.nombre_banco);
                return (
                  <div key={t.id} className="bg-white p-3 rounded-xl border border-amber-100 shadow-2xs flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0 shadow-xs ${tema.bgGradient}`}>
                        <CreditCard className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-bold text-primary text-xs leading-tight">{t.alias_tarjeta}</p>
                        <p className="text-[10px] text-muted">{t.nombre_banco}</p>
                      </div>
                    </div>
                    <div className="text-right text-[10px]">
                      <span className="block font-semibold text-amber-700">Corte: {ciclo.textoCorte}</span>
                      <span className="block font-bold text-status-danger">Pagar: {ciclo.textoPago}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {metricas.adeudoPendienteGeneral <= 0 && metricas.deudaTotalHistorica > 0 && (
          <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-2xl p-4 shadow-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-status-success flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-emerald-950">Cartera 100% al corriente</p>
                <p className="text-xs text-emerald-700">Todos los adeudos registrados han sido saldados y liquidados en su totalidad.</p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-white text-status-success border border-emerald-200 shadow-2xs">
              0 adeudos pendientes
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-card p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between text-muted text-xs font-semibold">
              <span>Total Clientes</span>
              <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-primary"><Users className="w-4 h-4" /></div>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-primary mt-3 tracking-tight">{metricas.totalClientes}</p>
            <p className="text-[11px] text-muted mt-0.5">En tu cartera</p>
          </div>
          <div className="bg-card p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between text-muted text-xs font-semibold">
              <span>Deuda Total</span>
              <div className="w-7 h-7 rounded-lg bg-red-50 flex items-center justify-center text-status-danger"><ArrowUpRight className="w-4 h-4" /></div>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-primary mt-3 tracking-tight">{formatearMoneda(metricas.deudaTotalHistorica)}</p>
            <p className="text-[11px] text-muted mt-0.5">Cargos históricos</p>
          </div>
          <div className="bg-card p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between text-muted text-xs font-semibold">
              <span>Total Recuperado</span>
              <div className="w-7 h-7 rounded-lg bg-emerald-50 flex items-center justify-center text-status-success"><ArrowDownLeft className="w-4 h-4" /></div>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-status-success mt-3 tracking-tight">{formatearMoneda(metricas.totalPagadoGeneral)}</p>
            <p className="text-[11px] text-muted mt-0.5">Abonos recibidos</p>
          </div>
          <div className="bg-card p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between text-muted text-xs font-semibold">
              <span>Saldo por Cobrar</span>
              <div
                className={`w-7 h-7 rounded-lg ${
                  metricas.adeudoPendienteGeneral <= 0 ? 'bg-emerald-50 text-status-success' : 'bg-amber-50 text-status-warning'
                } flex items-center justify-center`}
              >
                <Wallet className="w-4 h-4" />
              </div>
            </div>
            <p
              className={`text-2xl sm:text-3xl font-extrabold ${
                metricas.adeudoPendienteGeneral <= 0 ? 'text-status-success' : 'text-status-danger'
              } mt-3 tracking-tight`}
            >
              {formatearMoneda(Math.max(0, metricas.adeudoPendienteGeneral))}
            </p>
            <p className="text-[11px] text-muted mt-0.5">
              {metricas.adeudoPendienteGeneral <= 0 && metricas.deudaTotalHistorica > 0
                ? 'Liquidado al 100%'
                : 'Pendiente de pago'}
            </p>
          </div>
        </div>

        {/* Acciones Rápidas Principales para registrar fácilmente */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              setClienteSeleccionadoId(null);
              setModalDeudaOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-status-danger text-white text-xs font-bold hover:bg-red-700 transition shadow-xs"
          >
            <Plus className="w-4 h-4" /> Registrar Cargo / Deuda
          </button>

          <button
            type="button"
            onClick={() => {
              setClienteSeleccionadoId(null);
              setModalPagoOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-status-success text-white text-xs font-bold hover:bg-emerald-700 transition shadow-xs"
          >
            <Plus className="w-4 h-4" /> Registrar Abono
          </button>

          <button
            type="button"
            onClick={() => {
              setClienteParaEditar(null);
              setModalClienteOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-slate-800 transition shadow-xs"
          >
            <Plus className="w-4 h-4" /> Nuevo Cliente
          </button>
        </div>

        {/* Desglose de Abonos por Método de Pago */}
        <div className="bg-card p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <h3 className="text-xs font-bold text-primary uppercase tracking-wider">
              Abonos por Método de Pago (Efectivo vs. Transferencia)
            </h3>
            <span className="text-[11px] text-muted">
              Total recaudado: <span className="font-bold text-primary">{formatearMoneda(desgloseMetodos.totalGeneral)}</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-status-success flex items-center justify-center shrink-0">
                  <Banknote className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-emerald-800 block">Efectivo</span>
                  <p className="text-base font-extrabold text-status-success leading-tight">
                    {formatearMoneda(desgloseMetodos.efectivo.total)}
                  </p>
                </div>
              </div>
              <div className="text-right text-[11px]">
                <span className="font-bold text-emerald-900 block">{desgloseMetodos.efectivo.porcentaje}%</span>
                <span className="text-muted text-[10px]">{desgloseMetodos.efectivo.cantidad} abonos</span>
              </div>
            </div>

            <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <ArrowLeftRight className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-blue-800 block">Transferencia SPEI</span>
                  <p className="text-base font-extrabold text-blue-700 leading-tight">
                    {formatearMoneda(desgloseMetodos.transferencia.total)}
                  </p>
                </div>
              </div>
              <div className="text-right text-[11px]">
                <span className="font-bold text-blue-900 block">{desgloseMetodos.transferencia.porcentaje}%</span>
                <span className="text-muted text-[10px]">{desgloseMetodos.transferencia.cantidad} abonos</span>
              </div>
            </div>
          </div>

          {desgloseMetodos.totalGeneral > 0 && (
            <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden flex">
              <div
                style={{ width: `${desgloseMetodos.efectivo.porcentaje}%` }}
                className="bg-emerald-500 h-full transition-all"
                title={`Efectivo: ${desgloseMetodos.efectivo.porcentaje}%`}
              />
              <div
                style={{ width: `${desgloseMetodos.transferencia.porcentaje}%` }}
                className="bg-blue-600 h-full transition-all"
                title={`Transferencia: ${desgloseMetodos.transferencia.porcentaje}%`}
              />
            </div>
          )}
        </div>
      </section>

      {/* 2. SEGUNDO: CARTERA DE CLIENTES Y FILTROS MEJORADOS */}
      <section className="space-y-4">
        <ClientFilters
          busqueda={busqueda}
          onBusquedaChange={setBusqueda}
          filtroTipoDeuda={filtroTipoDeuda}
          onFiltroTipoDeudaChange={setFiltroTipoDeuda}
          filtroMontoPreset={filtroMontoPreset}
          onFiltroMontoPresetChange={setFiltroMontoPreset}
          montoMin={montoMin}
          onMontoMinChange={setMontoMin}
          montoMax={montoMax}
          onMontoMaxChange={setMontoMax}
          soloPendientes={soloPendientes}
          onSoloPendientesChange={setSoloPendientes}
          onLimpiarFiltros={limpiarFiltros}
          hayFiltrosActivos={hayFiltrosActivos}
          totalFiltrados={clientesFiltrados.length}
          onNuevoCliente={() => { setClienteParaEditar(null); setModalClienteOpen(true); }}
          tiposDisponibles={tiposDisponibles}
        />

        {clientesFiltrados.length === 0 ? (
          <div className="bg-card rounded-2xl border border-slate-200/80 p-10 text-center text-muted shadow-xs">
            <Users className="w-10 h-10 mx-auto text-muted mb-2 stroke-1" />
            <p className="text-sm font-semibold text-primary">No se encontraron clientes</p>
            <p className="text-xs text-muted mt-1">Prueba cambiando los filtros de búsqueda o monto, o registra uno nuevo.</p>
            <button
              onClick={() => { setClienteParaEditar(null); setModalClienteOpen(true); }}
              className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-primary bg-slate-100 hover:bg-slate-200 px-3.5 py-2 rounded-xl transition"
            >
              + Registrar un nuevo cliente
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {clientesFiltrados.map((c) => {
              const tipoDeuda = c.tipo_deuda || c.tipo_cliente || 'Préstamo personal';
              const portalUrl = `${window.location.origin}/portal/${c.token_compartir}`;
              const whatsappUrl = generarEnlaceWhatsApp(c, c.resumen.saldoPendiente, portalUrl);

              return (
                <div
                  key={c.id}
                  onClick={() => navigate(`/clientes/${c.id}`)}
                  className="bg-card rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col justify-between hover:border-primary/50 hover:shadow-md cursor-pointer transition group"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-sm font-bold text-primary leading-tight group-hover:text-blue-700 transition">
                            {c.nombre}
                          </h3>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setClienteParaEditar(c);
                              setModalClienteOpen(true);
                            }}
                            title="Editar información del cliente"
                            className="text-muted hover:text-primary transition p-0.5 rounded hover:bg-slate-100"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleEliminarCliente(c);
                            }}
                            title="Eliminar cliente"
                            className="text-muted hover:text-status-danger transition p-0.5 rounded hover:bg-red-50"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="inline-block mt-1 px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700">
                          {tipoDeuda}
                        </span>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${c.resumen.estaSaldada ? 'bg-emerald-50 text-status-success border border-emerald-200/60' : 'bg-red-50 text-status-danger border border-red-200/60'}`}>
                        {c.resumen.estaSaldada ? 'Saldada' : 'Pendiente'}
                      </span>
                    </div>

                    {c.telefono && (
                      <div className="flex items-center gap-1.5 text-xs text-muted mt-2.5">
                        <Phone className="w-3.5 h-3.5" />
                        <span>{c.telefono}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2 mt-4 pt-3.5 border-t border-slate-100 text-center">
                      <div>
                        <span className="block text-[10px] text-muted font-medium">Deuda</span>
                        <span className="text-xs font-bold text-primary">{formatearMoneda(c.resumen.totalDeuda)}</span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-muted font-medium">Pagado</span>
                        <span className="text-xs font-bold text-status-success">{formatearMoneda(c.resumen.totalPagado)}</span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-muted font-medium">Adeudo</span>
                        <span className={`text-xs font-bold ${c.resumen.saldoPendiente <= 0 ? 'text-status-success' : 'text-status-danger'}`}>
                          {formatearMoneda(c.resumen.saldoPendiente)}
                        </span>
                      </div>
                    </div>

                    {/* Enlace destacado del portal del cliente (fácil de ver y copiar) */}
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="mt-3.5 p-2 bg-slate-50/90 border border-slate-200/80 rounded-xl flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Globe className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span className="font-mono text-[11px] text-slate-600 truncate" title={portalUrl}>
                          {portalUrl}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopiarLink(c)}
                          className="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-[10px] font-bold text-slate-700 transition shadow-2xs"
                        >
                          {copiadoId === c.id ? '¡Copiado!' : 'Copiar'}
                        </button>
                        <a
                          href={portalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1 rounded-md text-slate-400 hover:text-blue-700 hover:bg-slate-100 transition"
                          title="Abrir portal del cliente"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1.5 text-xs text-emerald-600 hover:text-emerald-700 transition font-semibold"
                        title="Enviar recordatorio por WhatsApp"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopiarLink(c);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-primary transition font-medium"
                        title="Copiar enlace del portal"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>{copiadoId === c.id ? '¡Copiado!' : 'Compartir portal'}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setClienteSeleccionadoId(c.id || null);
                          setModalPagoOpen(true);
                        }}
                        className="w-full py-1.5 px-2 text-xs font-semibold rounded-xl bg-emerald-50 text-status-success hover:bg-emerald-100 border border-emerald-200/60 transition text-center shadow-2xs"
                      >
                        Abonar
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setClienteSeleccionadoId(c.id || null);
                          setModalDeudaOpen(true);
                        }}
                        className="w-full py-1.5 px-2 text-xs font-semibold rounded-xl bg-red-50 text-status-danger hover:bg-red-100 border border-red-200/60 transition text-center shadow-2xs"
                      >
                        Cargo
                      </button>
                      <Link
                        to={`/clientes/${c.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full py-1.5 px-2 text-xs font-bold rounded-xl bg-primary text-white hover:bg-slate-800 transition text-center flex items-center justify-center shadow-2xs"
                      >
                        Detalle
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. AL ÚLTIMO: LAS GRÁFICAS FINANCIERAS */}
      <section className="space-y-3 pt-2 border-t border-slate-200/60">
        <h2 className="text-sm font-bold text-primary tracking-tight">Estadísticas & Tendencias de Cobro</h2>
        <DashboardCharts clientes={clientes} deudas={deudas} pagos={pagos} />
      </section>

      <ClienteModal
        isOpen={modalClienteOpen}
        clienteParaEditar={clienteParaEditar}
        usuarioId={usuarioActual?.id}
        onClose={() => { setModalClienteOpen(false); setClienteParaEditar(null); }}
      />
      
      <DeudaModal
        isOpen={modalDeudaOpen}
        onClose={() => { setModalDeudaOpen(false); setClienteSeleccionadoId(null); }}
        clienteId={clienteSeleccionadoId || undefined}
      />
      <PagoModal
        isOpen={modalPagoOpen}
        onClose={() => { setModalPagoOpen(false); setClienteSeleccionadoId(null); }}
        clienteId={clienteSeleccionadoId || undefined}
      />

      <ConfirmModal
        isOpen={Boolean(clienteAEliminar)}
        onClose={() => setClienteAEliminar(null)}
        onConfirm={confirmarEliminarCliente}
        cargando={eliminandoCliente}
        titulo="Eliminar Cliente"
        mensaje={`¿Estás seguro de eliminar a ${clienteAEliminar?.nombre}?\n\nEsta acción eliminará permanentemente al cliente junto con todas sus deudas y abonos registrados tanto en este dispositivo como en la nube.`}
        textoConfirmar="Eliminar Cliente"
        variante="peligro"
      />
    </div>
  );
}
