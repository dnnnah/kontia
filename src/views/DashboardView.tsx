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
} from 'lucide-react';
import { db } from '../db';
import { Cliente } from '../types';
import {
  calcularSaldoCliente,
  calcularMetricasDashboard,
  formatearMoneda,
} from '../utils/calculations';
import ClienteModal from '../components/ClienteModal';
import DeudaModal from '../components/DeudaModal';
import PagoModal from '../components/PagoModal';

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
  const [filtroTipo, setFiltroTipo] = useState<string>('todos');
  const [copiadoId, setCopiadoId] = useState<number | null>(null);

  const metricas = calcularMetricasDashboard(clientes.length, deudas, pagos);

  // Tarjetas con corte o pago próximo (Fase 2 Plus)
  const hoyDia = new Date().getDate();
  const tarjetasAlerta = tarjetas.filter((t) => {
    if (t.tipo_tarjeta !== 'credito') return false;
    const corte = t.dia_corte || 0;
    const limite = t.dia_limite_pago || 0;
    const diasAlCorte = corte >= hoyDia ? corte - hoyDia : 30 - (hoyDia - corte);
    const diasAlLimite = limite >= hoyDia ? limite - hoyDia : 30 - (hoyDia - limite);
    return diasAlCorte <= 4 || diasAlLimite <= 4;
  });

  // Resúmenes por cliente
  const clientesConResumen = clientes.map((c) => {
    const deudasCliente = deudas.filter((d) => d.cliente_id === c.id);
    const pagosCliente = pagos.filter((p) => p.cliente_id === c.id);
    const resumen = calcularSaldoCliente(deudasCliente, pagosCliente);
    return { ...c, resumen };
  });

  // Filtros combinados
  const clientesFiltrados = clientesConResumen.filter((c) => {
    if (soloPendientes && c.resumen.estaSaldada) return false;
    if (filtroTipo !== 'todos' && c.tipo_cliente !== filtroTipo) return false;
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
      {/* Alertas de Tarjetas */}
      {tarjetasAlerta.length > 0 && (
        <section className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-status-warning font-semibold text-sm mb-2">
            <AlertTriangle className="w-4 h-4" />
            <span>Tarjetas próximas a corte o límite de pago</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {tarjetasAlerta.map((t) => (
              <div key={t.id} className="bg-white/80 p-2.5 rounded-lg border border-amber-100 text-xs flex justify-between items-center">
                <div>
                  <p className="font-bold text-primary">{t.nombre_banco} - {t.alias_tarjeta}</p>
                  <p className="text-muted">Corte: día {t.dia_corte} | Límite: día {t.dia_limite_pago}</p>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">Atención</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Métricas Generales */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card p-4 rounded-xl border border-border shadow-sm">
          <div className="flex items-center justify-between text-muted text-xs font-medium">
            <span>Total Clientes</span>
            <Users className="w-4 h-4 text-muted" />
          </div>
          <p className="text-2xl font-bold text-primary mt-2">{metricas.totalClientes}</p>
          <p className="text-xs text-muted mt-1">Registrados en cartera</p>
        </div>

        <div className="bg-card p-4 rounded-xl border border-border shadow-sm">
          <div className="flex items-center justify-between text-muted text-xs font-medium">
            <span>Deuda Total</span>
            <ArrowUpRight className="w-4 h-4 text-status-danger" />
          </div>
          <p className="text-2xl font-bold text-primary mt-2">{formatearMoneda(metricas.deudaTotalHistorica)}</p>
          <p className="text-xs text-muted mt-1">Cargos históricos</p>
        </div>

        <div className="bg-card p-4 rounded-xl border border-border shadow-sm">
          <div className="flex items-center justify-between text-muted text-xs font-medium">
            <span>Total Pagado</span>
            <ArrowDownLeft className="w-4 h-4 text-status-success" />
          </div>
          <p className="text-2xl font-bold text-status-success mt-2">{formatearMoneda(metricas.totalPagadoGeneral)}</p>
          <p className="text-xs text-muted mt-1">Dinero recuperado</p>
        </div>

        <div className="bg-card p-4 rounded-xl border border-border shadow-sm">
          <div className="flex items-center justify-between text-muted text-xs font-medium">
            <span>Adeudo Pendiente</span>
            <Wallet className="w-4 h-4 text-status-warning" />
          </div>
          <p className="text-2xl font-bold text-status-danger mt-2">{formatearMoneda(metricas.adeudoPendienteGeneral)}</p>
          <p className="text-xs text-muted mt-1">Total por cobrar</p>
        </div>
      </section>

      {/* Barra de Filtros y Búsqueda */}
      <section className="bg-card rounded-xl border border-border p-4 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="flex-1 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar cliente por nombre..."
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-border focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <select
            value={filtroTipo}
            onChange={(e) => setFiltroTipo(e.target.value)}
            className="px-3 py-1.5 text-sm rounded-lg border border-border bg-white text-primary focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="todos">Todos los tipos</option>
            <option value="Familia">Familia</option>
            <option value="Amigos">Amigos</option>
            <option value="Conocidos">Conocidos</option>
            <option value="Tienda en línea">Tienda en línea</option>
            <option value="Trabajo">Trabajo</option>
            <option value="Otro">Otro</option>
          </select>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={soloPendientes}
              onChange={(e) => setSoloPendientes(e.target.checked)}
              className="rounded border-border text-primary focus:ring-primary"
            />
            Solo con adeudo pendiente
          </label>

          <button
            type="button"
            onClick={() => setModalClienteOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-slate-800 transition"
          >
            <Plus className="w-4 h-4" />
            Nuevo Cliente
          </button>
        </div>
      </section>

      {/* Lista de Clientes (Cards) */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-primary">Cartera de Clientes ({clientesFiltrados.length})</h2>

        {clientesFiltrados.length === 0 ? (
          <div className="bg-card rounded-xl border border-border p-8 text-center text-muted">
            <p className="text-sm">No se encontraron clientes con los filtros seleccionados.</p>
            <button
              onClick={() => setModalClienteOpen(true)}
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary underline"
            >
              + Registrar un nuevo cliente
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {clientesFiltrados.map((c) => (
              <div key={c.id} className="bg-card rounded-xl border border-border p-4 shadow-sm flex flex-col justify-between hover:border-slate-300 transition">
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-primary leading-tight">{c.nombre}</h3>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-muted">
                        {c.tipo_cliente}
                      </span>
                    </div>

                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      c.resumen.estaSaldada ? 'bg-emerald-50 text-status-success' : 'bg-red-50 text-status-danger'
                    }`}>
                      {c.resumen.estaSaldada ? 'Saldada' : 'Pendiente'}
                    </span>
                  </div>

                  {c.telefono && (
                    <div className="flex items-center gap-1.5 text-xs text-muted mt-2">
                      <Phone className="w-3.5 h-3.5" />
                      <span>{c.telefono}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-border text-center">
                    <div>
                      <span className="block text-[10px] text-muted">Deuda</span>
                      <span className="text-xs font-bold text-primary">{formatearMoneda(c.resumen.totalDeuda)}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-muted">Pagado</span>
                      <span className="text-xs font-bold text-status-success">{formatearMoneda(c.resumen.totalPagado)}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-muted">Adeudo</span>
                      <span className="text-xs font-bold text-status-danger">{formatearMoneda(c.resumen.saldoPendiente)}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-border flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopiarLink(c)}
                    className="inline-flex items-center gap-1 text-xs text-muted hover:text-primary transition"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{copiadoId === c.id ? '¡Copiado!' : 'Compartir'}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setClienteSeleccionadoId(c.id || null);
                        setModalPagoOpen(true);
                      }}
                      className="px-2.5 py-1 text-xs font-medium rounded border border-border hover:bg-slate-50 transition"
                    >
                      Abonar
                    </button>
                    <Link
                      to={`/clientes/${c.id}`}
                      className="px-2.5 py-1 text-xs font-semibold rounded bg-primary text-white hover:bg-slate-800 transition"
                    >
                      Detalle
                    </Link>
                  </div>
                </div>
              </div>
            ))}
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
