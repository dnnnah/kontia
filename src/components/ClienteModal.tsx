import { useState, useEffect } from 'react';
import { X, UserPlus, UserCheck } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { Cliente, TipoDeuda, CategoriaDeuda } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  clienteParaEditar?: Cliente | null;
  usuarioId?: number;
  onCreated?: (clienteId: number) => void;
  onUpdated?: () => void;
}

const TIPOS_DEUDA: TipoDeuda[] = [
  'Préstamo personal',
  'Compra con tarjeta',
  'Servicio compartido',
  'Venta / Negocio',
  'Familiar',
  'Otro',
];

export default function ClienteModal({
  isOpen,
  onClose,
  clienteParaEditar,
  usuarioId,
  onCreated,
  onUpdated,
}: Props) {
  const todasCategorias = useLiveQuery(() => db.categorias_deuda.toArray(), []) || [];
  const categoriasUsuario = todasCategorias.filter((c: CategoriaDeuda) => !c.usuario_id || c.usuario_id === usuarioId);

  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [tipoDeuda, setTipoDeuda] = useState<string>('Préstamo personal');
  const [cargando, setCargando] = useState(false);

  const esEdicion = Boolean(clienteParaEditar && clienteParaEditar.id);

  useEffect(() => {
    if (clienteParaEditar) {
      setNombre(clienteParaEditar.nombre || '');
      setTelefono(clienteParaEditar.telefono || '');
      setTipoDeuda((clienteParaEditar.tipo_deuda as TipoDeuda) || 'Préstamo personal');
    } else {
      setNombre('');
      setTelefono('');
      setTipoDeuda('Préstamo personal');
    }
  }, [clienteParaEditar, isOpen]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return;

    setCargando(true);
    try {
      if (esEdicion && clienteParaEditar?.id) {
        await db.clientes.update(clienteParaEditar.id, {
          nombre: nombre.trim(),
          telefono: telefono.replace(/\D/g, '').slice(0, 10),
          tipo_deuda: tipoDeuda,
          tipo_cliente: tipoDeuda,
        });
        if (onUpdated) onUpdated();
      } else {
        const id = await db.clientes.add({
          uuid: crypto.randomUUID(),
          usuario_id: usuarioId,
          nombre: nombre.trim(),
          telefono: telefono.replace(/\D/g, '').slice(0, 10),
          tipo_deuda: tipoDeuda,
          tipo_cliente: tipoDeuda,
          token_compartir: crypto.randomUUID(),
          fecha_creacion: new Date().toISOString(),
        });
        if (onCreated) onCreated(Number(id));
      }
      setNombre('');
      setTelefono('');
      onClose();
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
          <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-primary">
            {esEdicion ? <UserCheck className="w-5 h-5 text-emerald-600" /> : <UserPlus className="w-5 h-5" />}
          </div>
          <div>
            <h3 className="text-base font-bold text-primary">
              {esEdicion ? 'Editar Información del Cliente' : 'Registrar Cliente'}
            </h3>
            <p className="text-xs text-muted">
              {esEdicion ? 'Actualiza los datos de contacto y tipo de deuda' : 'Generará automáticamente su enlace público seguro'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Nombre Completo *</label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Carlos Mendoza"
              className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Teléfono (solo dígitos numéricos)</label>
            <input
              type="tel"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={10}
              value={telefono}
              onKeyDown={(e) => {
                if (
                  !/[0-9]/.test(e.key) &&
                  !['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter'].includes(e.key)
                ) {
                  e.preventDefault();
                }
              }}
              onPaste={(e) => {
                e.preventDefault();
                const pastedText = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 10);
                setTelefono(pastedText);
              }}
              onChange={(e) => setTelefono(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="Ej. 5512345678 (10 dígitos)"
              className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium font-mono"
            />
            <p className="text-[10px] text-muted mt-1">Solo dígitos del 0 al 9, sin guiones ni espacios.</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Tipo de Deuda *</label>
            <select
              value={tipoDeuda}
              onChange={(e) => setTipoDeuda(e.target.value)}
              className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-primary font-medium"
            >
              {TIPOS_DEUDA.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {tipo}
                </option>
              ))}
              {categoriasUsuario
                .filter((cat: CategoriaDeuda) => !TIPOS_DEUDA.includes(cat.nombre as any))
                .map((cat: CategoriaDeuda) => (
                  <option key={cat.id} value={cat.nombre}>
                    {cat.nombre}
                  </option>
                ))}
            </select>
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
              className="px-5 py-2 text-xs font-bold rounded-xl bg-primary text-white hover:bg-slate-800 transition disabled:opacity-50 shadow-xs"
            >
              {cargando ? 'Guardando...' : esEdicion ? 'Actualizar Cliente' : 'Guardar Cliente'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
