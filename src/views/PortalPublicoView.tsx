import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ShieldCheck, Receipt, Banknote, Calendar, CreditCard, Loader2 } from 'lucide-react';
import { db } from '../db';
import { calcularSaldoCliente, formatearMoneda } from '../utils/calculations';

interface PortalRemotoData {
  cliente: {
    id: number;
    nombre: string;
    telefono?: string;
    tipo_cliente: string;
  };
  resumen: {
    totalDeuda: number;
    totalPagado: number;
    saldoPendiente: number;
    estaSaldada: boolean;
  };
  deudas: Array<{
    id: number;
    monto_total: number;
    descripcion: string;
    fecha_registro: string;
    fecha_limite_pago?: string;
    categoria_nombre?: string;
    alias_tarjeta?: string;
    nombre_banco?: string;
  }>;
  pagos: Array<{
    id: number;
    monto: number;
    metodo_pago: 'efectivo' | 'transferencia';
    fecha_pago: string;
    descripcion?: string;
    deuda_id?: number;
    deuda_asociada_descripcion?: string;
  }>;
}

export default function PortalPublicoView() {
  const { token } = useParams<{ token: string }>();

  // 1. Intentar consulta local en Dexie (IndexedDB)
  const clienteLocal = useLiveQuery(
    () => (token ? db.clientes.where('token_compartir').equals(token).first() : undefined),
    [token]
  );

  const clienteId = clienteLocal?.id;
  const deudasLocales = useLiveQuery(
    () => (clienteId ? db.deudas.where('cliente_id').equals(clienteId).toArray() : []),
    [clienteId]
  ) || [];

  const pagosLocales = useLiveQuery(
    () => (clienteId ? db.pagos.where('cliente_id').equals(clienteId).toArray() : []),
    [clienteId]
  ) || [];

  const categorias = useLiveQuery(() => db.categorias_deuda.toArray(), []) || [];
  const tarjetas = useLiveQuery(() => db.tarjetas.toArray(), []) || [];

  // 2. Consulta remota si no está en el dispositivo local (ej. el cliente abriendo en su móvil)
  const [datosRemotos, setDatosRemotos] = useState<PortalRemotoData | null>(null);
  const [cargandoRemoto, setCargandoRemoto] = useState(false);
  const [errorRemoto, setErrorRemoto] = useState<string | null>(null);

  useEffect(() => {
    // Si ya existe localmente en el dispositivo del administrador, no consultar a la API
    if (clienteLocal || !token) return;

    let cancelado = false;
    setCargandoRemoto(true);
    setErrorRemoto(null);

    fetch(`/api/portal/${token}`)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('No se encontró el estado de cuenta solicitado');
        }
        return res.json();
      })
      .then((data: PortalRemotoData) => {
        if (!cancelado) {
          setDatosRemotos(data);
          setCargandoRemoto(false);
        }
      })
      .catch((err) => {
        if (!cancelado) {
          setErrorRemoto(err instanceof Error ? err.message : 'Error al cargar cuenta');
          setCargandoRemoto(false);
        }
      });

    return () => {
      cancelado = true;
    };
  }, [token, clienteLocal]);

  // Si está buscando en el servidor remoto
  if (!clienteLocal && cargandoRemoto) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 text-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin mb-3" />
        <p className="text-sm font-semibold text-primary">Cargando estado de cuenta en tiempo real...</p>
        <p className="text-xs text-muted mt-1">Conectando con el servidor seguro de kontia</p>
      </div>
    );
  }

  // Si no se encuentra ni local ni remotamente
  if (!clienteLocal && !datosRemotos) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="bg-card max-w-md w-full p-8 rounded-2xl border border-border text-center shadow-sm">
          <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mx-auto text-muted mb-3">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-base font-bold text-primary">Estado de Cuenta No Encontrado</h1>
          <p className="text-xs text-muted mt-2">
            {errorRemoto || 'El enlace de consulta no es válido o la cuenta no existe. Por favor contacta a la persona que te compartió el portal.'}
          </p>
        </div>
      </div>
    );
  }

  // Consolidar datos (usar local si existe, de lo contrario usar datos remotos)
  const nombreCliente = clienteLocal ? clienteLocal.nombre : datosRemotos!.cliente.nombre;
  const resumen = clienteLocal
    ? calcularSaldoCliente(deudasLocales, pagosLocales)
    : datosRemotos!.resumen;

  const movimientos = clienteLocal
    ? [
        ...deudasLocales.map((d) => ({
          ...d,
          tipoMov: 'deuda' as const,
          fecha: d.fecha_registro,
          montoTotal: d.monto_total,
          categoriaTexto: categorias.find((c) => c.id === d.categoria_id)?.nombre,
          tarjetaTexto: tarjetas.find((t) => t.id === d.tarjeta_id)?.alias_tarjeta,
          asociada: undefined,
        })),
        ...pagosLocales.map((p) => ({
          ...p,
          tipoMov: 'pago' as const,
          fecha: p.fecha_pago,
          montoTotal: p.monto,
          categoriaTexto: undefined,
          tarjetaTexto: undefined,
          asociada: p.deuda_id ? deudasLocales.find((d) => d.id === p.deuda_id)?.descripcion : undefined,
        })),
      ].sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
    : [
        ...datosRemotos!.deudas.map((d) => ({
          id: d.id,
          tipoMov: 'deuda' as const,
          fecha: d.fecha_registro,
          descripcion: d.descripcion,
          montoTotal: Number(d.monto_total),
          categoriaTexto: d.categoria_nombre,
          tarjetaTexto: d.alias_tarjeta,
          metodo_pago: undefined,
          asociada: undefined,
        })),
        ...datosRemotos!.pagos.map((p) => ({
          id: p.id,
          tipoMov: 'pago' as const,
          fecha: p.fecha_pago,
          descripcion: p.descripcion,
          montoTotal: Number(p.monto),
          categoriaTexto: undefined,
          tarjetaTexto: undefined,
          metodo_pago: p.metodo_pago,
          asociada: p.deuda_asociada_descripcion,
        })),
      ].sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

  return (
    <div className="min-h-screen bg-background text-primary py-8 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Encabezado Institucional kontia */}
        <header className="bg-card rounded-2xl border border-border p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <img
                src="/logo.svg"
                alt="kontia"
                className="w-7 h-7 rounded-lg object-cover shadow-2xs border border-slate-200/60"
              />
              <span className="text-xs font-extrabold text-primary lowercase tracking-tight">
                kontia
              </span>
              <span className="text-muted text-xs">•</span>
              <span className="text-xs font-semibold text-muted uppercase tracking-wider">
                Transparencia Financiera
              </span>
            </div>
            <h1 className="text-xl font-bold text-primary mt-2">Estado de Cuenta de {nombreCliente}</h1>
            <p className="text-xs text-muted mt-0.5">Consulta en tiempo real (solo lectura)</p>
          </div>

          <div className="sm:text-right">
            <span
              className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${
                resumen.estaSaldada ? 'bg-emerald-50 text-status-success' : 'bg-red-50 text-status-danger'
              }`}
            >
              {resumen.estaSaldada ? 'Cuenta Saldada' : 'Saldo Pendiente'}
            </span>
          </div>
        </header>

        {/* Resumen Destacado */}
        <section className="bg-card rounded-2xl border border-border p-6 shadow-sm">
          <span className="text-xs font-semibold text-muted uppercase tracking-wider block">Saldo Actual Pendiente</span>
          <p
            className={`text-3xl sm:text-4xl font-extrabold mt-1 ${
              resumen.estaSaldada ? 'text-status-success' : 'text-status-danger'
            }`}
          >
            {formatearMoneda(resumen.saldoPendiente)}
          </p>

          <div className="grid grid-cols-2 gap-3 mt-6 pt-4 border-t border-border">
            <div>
              <span className="block text-xs text-muted">Total de Cargos Históricos</span>
              <span className="text-sm font-bold text-primary">{formatearMoneda(resumen.totalDeuda)}</span>
            </div>
            <div>
              <span className="block text-xs text-muted">Total de Abonos Realizados</span>
              <span className="text-sm font-bold text-status-success">{formatearMoneda(resumen.totalPagado)}</span>
            </div>
          </div>
        </section>

        {/* Historial Cronológico */}
        <section className="bg-card rounded-2xl border border-border p-6 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-primary">Historial de Movimientos ({movimientos.length})</h2>

          {movimientos.length === 0 ? (
            <p className="text-xs text-muted text-center py-6">No hay movimientos registrados en esta cuenta.</p>
          ) : (
            <div className="divide-y divide-border">
              {movimientos.map((m) => {
                const esDeuda = m.tipoMov === 'deuda';

                return (
                  <div key={`${m.tipoMov}-${m.id}`} className="py-3.5 flex items-start justify-between gap-3 text-xs">
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          esDeuda ? 'bg-red-50 text-status-danger' : 'bg-emerald-50 text-status-success'
                        }`}
                      >
                        {esDeuda ? <Receipt className="w-4 h-4" /> : <Banknote className="w-4 h-4" />}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-bold text-primary">
                            {esDeuda ? m.descripcion : `Abono (${m.metodo_pago || 'registrado'})`}
                          </p>
                          {m.asociada && (
                            <span className="bg-emerald-50 text-status-success font-bold px-1.5 py-0.5 rounded text-[10px] border border-emerald-200/60">
                              Abono a: {m.asociada}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-muted text-[11px] mt-1">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" /> {m.fecha}
                          </span>
                          {m.categoriaTexto && (
                            <span className="bg-slate-100 px-1.5 py-0.5 rounded">{m.categoriaTexto}</span>
                          )}
                          {m.tarjetaTexto && (
                            <span className="flex items-center gap-1 bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded">
                              <CreditCard className="w-3 h-3" /> {m.tarjetaTexto}
                            </span>
                          )}
                          {!esDeuda && m.descripcion && !m.asociada && <span>• {m.descripcion}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className={`font-bold text-sm ${esDeuda ? 'text-status-danger' : 'text-status-success'}`}>
                        {esDeuda ? '+' : '-'}
                        {formatearMoneda(m.montoTotal)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Footer */}
        <footer className="text-center text-[11px] text-muted py-4">
          <p>kontia • Portal Seguro y Transparente</p>
        </footer>
      </div>
    </div>
  );
}
