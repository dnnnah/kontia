import { Users, ArrowUpRight, ArrowDownLeft, Wallet } from 'lucide-react';

export default function App() {
  const metrics = [
    { title: 'Total Clientes', value: '0', sub: 'Activos', icon: Users, color: 'text-muted' },
    { title: 'Deuda Total', value: '$0.00', sub: 'Histórica', icon: ArrowUpRight, color: 'text-status-danger' },
    { title: 'Total Pagado', value: '$0.00', sub: 'Abonos', icon: ArrowDownLeft, color: 'text-status-success' },
    { title: 'Adeudo Pendiente', value: '$0.00', sub: 'Por cobrar', icon: Wallet, color: 'text-status-warning' },
  ];

  return (
    <div className="min-h-screen bg-background text-primary flex flex-col justify-between">
      <header className="bg-card border-b border-border px-4 py-3 sm:px-6 sticky top-0 z-10 safe-top">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary text-white font-bold flex items-center justify-center">FC</div>
            <div>
              <h1 className="text-base font-bold text-primary leading-tight">FinanzasControl</h1>
              <p className="text-xs text-muted">Gestión de Cobros & Tarjetas PWA</p>
            </div>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-status-success">Offline Ready</span>
        </div>
      </header>

      <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6 flex-1">
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {metrics.map((m) => {
            const Icon = m.icon;
            return (
              <div key={m.title} className="bg-card p-4 rounded-xl border border-border shadow-sm">
                <div className="flex items-center justify-between text-muted text-xs font-medium">
                  <span>{m.title}</span>
                  <Icon className={`w-4 h-4 ${m.color}`} />
                </div>
                <p className="text-2xl font-bold mt-2">{m.value}</p>
                <p className="text-xs text-muted mt-1">{m.sub}</p>
              </div>
            );
          })}
        </section>

        <section className="bg-card rounded-xl border border-border p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">Bienvenido a FinanzasControl</h2>
            <p className="text-sm text-muted">Comienza registrando tu primer cliente o asociando tarjetas bancarias.</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-slate-800 transition">+ Nuevo Cliente</button>
            <button type="button" className="px-4 py-2 rounded-lg border border-border bg-white text-primary text-sm font-medium hover:bg-slate-50 transition">+ Registrar Pago</button>
          </div>
        </section>
      </main>
    </div>
  );
}
