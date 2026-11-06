import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import {
  Users,
  ArrowUpRight,
  ArrowDownLeft,
  Wallet,
  AlertTriangle,
  Plus,
  Share2,
  Phone,
  Search,
  CreditCard,
  MessageCircle,
} from 'lucide-react';
import { db } from '../db';
import { Cliente, TipoDeuda } from '../types';
import {
  calcularSaldoCliente,
  calcularMetricasDashboard,
  formatearMoneda,
} from '../utils/calculations';
import { resolverTemaTarjeta } from '../utils/cardThemes';
import { generarEnlaceWhatsApp } from '../utils/whatsapp';
import { calcularCicloTarjeta } from '../utils/cardBilling';
import ClienteModal from '../components/ClienteModal';
import DeudaModal from '../components/DeudaModal';
import PagoModal from '../components/PagoModal';
import DashboardCharts from '../components/DashboardCharts';

const TIPOS_DEUDA_FILTRO: (TipoDeuda | 'todos')[] = [
  'todos',
  'Préstamo personal',
  'Compra con tarjeta',
  'Servicio compartido',
  'Venta / Negocio',
  'Familiar',
  'Otro',
];

const RANGOS_MONTO = [
  { label: 'Cualquier monto', value: 'todos' },
  { label: '$1 - $1,000', value: '1-1000' },
  { label: '$1,001 - $5,000', value: '1001-5000' },
  { label: 'Más de $5,000', value: '5001+' },
];

export default function DashboardView() {
  const clientes = useLiveQuery(() => db.clientes.toArray(), []) || [];
  const deudas = useLiveQuery(() => db.deudas.toArray(), []) || [];
  const pagos = useLiveQuery(() => db.pagos.toArray(), []) || [];
  const tarjetas = useLiveQuery(() => db.tarjetas.toArray(), []) || [];

  const [modalClienteOpen, setModalClienteOpen] = useState(false);
  const [modalDeudaOpen, setModalDeudaOpen] = useState(false);
  const [modalPagoOpen, setModalPagoOpen] = useState(false);
  const [clienteSeleccionadoId, setClienteSeleccionadoId] = useState<number | null>(null);

  const [busqueda, setBusqueda] = useState('');
  const [soloPendientes, setSoloPendientes] = useState(false);
  const [filtroTipoDeuda, setFiltroTipoDeuda] = useState<string>('todos');
  const [filtroMonto, setFiltroMonto] = useState<string>('todos');
  const [copiadoId, setCopiadoId] = useState<number | null>(null);

  const metricas = calcularMetricasDashboard(clientes.length, deudas, pagos);

  // Tarjetas con corte o límite de pago próximo calculado con precisión según el mes
  const tarjetasAlerta = tarjetas
    .filter((t) => t.tipo_tarjeta === 'credito' && t.dia_corte)
    .map((t) => {
      const ciclo = calcularCicloTarjeta(t.dia_corte!, t.dia_limite_pago);
      return { tarjeta: t, ciclo };
    })
    .filter(({ ciclo }) => ciclo.alertaCorte || ciclo.alertaPago);

  // Resúmenes por cliente
  const clientesConResumen = clientes.map((c) => {
    const deudasCliente = deudas.filter((d) => d.cliente_id === c.id);
    const pagosCliente = pagos.filter((p) => p.cliente_id === c.id);
    const resumen = calcularSaldoCliente(deudasCliente, pagosCliente);
    return { ...c, resumen };
  });

  // Filtros combinados por Tipo de Deuda, Rango de montos y búsqueda
  const clientesFiltrados = clientesConResumen.filter((c) => {
    const tipo = c.tipo_deuda || c.tipo_cliente || 'Otro';
    const saldo = c.resumen.saldoPendiente;

    if (soloPendientes && c.resumen.estaSaldada) return false;
    if (filtroTipoDeuda !== 'todos' && tipo !== filtroTipoDeuda) return false;

    if (filtroMonto === '1-1000' && (saldo <= 0 || saldo > 1000)) return false;
    if (filtroMonto === '1001-5000' && (saldo <= 1000 || saldo > 5000)) return false;
    if (filtroMonto === '5001+' && saldo <= 5000) return false;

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

  return (
    <div className="space-y-6">
      {/* Alertas visuales para Tarjetas Bancarias */}
      {tarjetasAlerta.length > 0 && (
        <section className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200/80 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center gap-2 text-amber-800 font-bold text-xs uppercase tracking-wider mb-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>Fechas de corte y límite de pago próximas</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {tarjetasAlerta.map(({ tarjeta: t, ciclo }) => {
              const tema = resolverTemaTarjeta(t.banco_id, t.nombre_banco);
              return (
                <div
                  key={t.id}
                  className="bg-white p-3 rounded-xl border border-amber-100 shadow-2xs flex items-center justify-between gap-3"
                >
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
        </section>
      )}

      {/* Métricas Generales con Diseño Profesional */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-muted text-xs font-semibold">
            <span>Total Clientes</span>
            <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-primary">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-primary mt-3 tracking-tight">{metricas.totalClientes}</p>
          <p className="text-[11px] text-muted mt-0.5">En cartera activa</p>
        </div>

        <div className="bg-card p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-muted text-xs font-semibold">
            <span>Deuda Total</span>
            <div className="w-7 h-7 rounded-lg bg-red-50 flex items-center justify-center text-status-danger">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-primary mt-3 tracking-tight">{formatearMoneda(metricas.deudaTotalHistorica)}</p>
          <p className="text-[11px] text-muted mt-0.5">Cargos históricos</p>
        </div>

        <div className="bg-card p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-muted text-xs font-semibold">
            <span>Total Recuperado</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 flex items-center justify-center text-status-success">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-status-success mt-3 tracking-tight">{formatearMoneda(metricas.totalPagadoGeneral)}</p>
          <p className="text-[11px] text-muted mt-0.5">Abonos recibidos</p>
        </div>

        <div className="bg-card p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-muted text-xs font-semibold">
            <span>Saldo por Cobrar</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 flex items-center justify-center text-status-warning">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-status-danger mt-3 tracking-tight">{formatearMoneda(metricas.adeudoPendienteGeneral)}</p>
          <p className="text-[11px] text-muted mt-0.5">Pendiente de pago</p>
        </div>
      </section>

      {/* Gráficas Financieras del Dashboard */}
      <DashboardCharts clientes={clientes} deudas={deudas} pagos={pagos} />

      {/* Barra de Filtros y Búsqueda por Tipo de Deuda y Montos */}
      <section className="bg-card rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="flex-1 flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-muted" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar cliente por nombre..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary transition"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <label className="text-[11px] font-bold text-muted whitespace-nowrap">Tipo:</label>
            <select
              value={filtroTipoDeuda}
              onChange={(e) => setFiltroTipoDeuda(e.target.value)}
              className="px-2.5 py-2 text-xs rounded-xl border border-slate-200 bg-white text-primary focus:outline-none focus:ring-2 focus:ring-primary font-medium"
            >
              {TIPOS_DEUDA_FILTRO.map((t) => (
                <option key={t} value={t}>
                  {t === 'todos' ? 'Todos los tipos' : t}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label className="text-[11px] font-bold text-muted whitespace-nowrap">Monto:</label>
            <select
              value={filtroMonto}
              onChange={(e) => setFiltroMonto(e.target.value)}
              className="px-2.5 py-2 text-xs rounded-xl border border-slate-200 bg-white text-primary focus:outline-none focus:ring-2 focus:ring-primary font-medium"
            >
              {RANGOS_MONTO.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-primary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={soloPendientes}
              onChange={(e) => setSoloPendientes(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary"
            />
            Solo con saldo pendiente
          </label>

          <button
            type="button"
            onClick={() => setModalClienteOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-slate-800 transition shadow-xs shrink-0"
          >
            <Plus className="w-4 h-4" />
            Nuevo Cliente
          </button>
        </div>
      </section>

      {/* Lista de Clientes (Cards Modernas) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-primary tracking-tight">Cartera de Clientes ({clientesFiltrados.length})</h2>
          {filtroTipoDeuda !== 'todos' && (
            <span className="text-[11px] text-muted font-medium">Filtrado por: {filtroTipoDeuda}</span>
          )}
        </div>

        {clientesFiltrados.length === 0 ? (
          <div className="bg-card rounded-2xl border border-slate-200/80 p-10 text-center text-muted shadow-xs">
            <Users className="w-10 h-10 mx-auto text-muted mb-2 stroke-1" />
            <p className="text-sm font-semibold text-primary">No se encontraron clientes</p>
            <p className="text-xs text-muted mt-1">Prueba cambiando los filtros de tipo de deuda o monto, o registra uno nuevo.</p>
            <button
              onClick={() => setModalClienteOpen(true)}
              className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-primary bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition"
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
                  className="bg-card rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col justify-between hover:border-slate-400/60 hover:shadow-sm transition"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-primary leading-tight">{c.nombre}</h3>
                        <span className="inline-block mt-1 px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700">
                          {tipoDeuda}
                        </span>
                      </div>

                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          c.resumen.estaSaldada
                            ? 'bg-emerald-50 text-status-success border border-emerald-200/60'
                            : 'bg-red-50 text-status-danger border border-red-200/60'
                        }`}
                      >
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
                        <span className="text-xs font-bold text-status-danger">{formatearMoneda(c.resumen.saldoPendiente)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopiarLink(c)}
                        className="inline-flex items-center gap-1 text-xs text-muted hover:text-primary transition font-medium"
                        title="Copiar enlace del portal"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>{copiadoId === c.id ? '¡Copiado!' : 'Enlace'}</span>
                      </button>

                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-emerald-600 hover:text-emerald-700 transition font-medium"
                        title="Enviar por WhatsApp"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setClienteSeleccionadoId(c.id || null);
                          setModalPagoOpen(true);
                        }}
                        className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 hover:bg-slate-50 transition"
                      >
                        Abonar
                      </button>
                      <Link
                        to={`/clientes/${c.id}`}
                        className="px-3 py-1 text-xs font-semibold rounded-lg bg-primary text-white hover:bg-slate-800 transition"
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

      {/* Modales */}
      <ClienteModal isOpen={modalClienteOpen} onClose={() => setModalClienteOpen(false)} />
      {clienteSeleccionadoId && (
        <>
          <DeudaModal
            isOpen={modalDeudaOpen}
            onClose={() => {
              setModalDeudaOpen(false);
              setClienteSeleccionadoId(null);
            }}
            clienteId={clienteSeleccionadoId}
          />
          <PagoModal
            isOpen={modalPagoOpen}
            onClose={() => {
              setModalPagoOpen(false);
              setClienteSeleccionadoId(null);
            }}
            clienteId={clienteSeleccionadoId}
          />
        </>
      )}
    </div>
  );
}
