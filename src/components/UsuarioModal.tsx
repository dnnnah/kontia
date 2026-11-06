import { useState, useEffect } from 'react';
import { X, User, Lock, KeyRound, Mail } from 'lucide-react';
import { db } from '../db';
import { Usuario } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  usuarioActual?: Usuario | null;
  onSaved?: () => void;
}

export default function UsuarioModal({ isOpen, onClose, usuarioActual, onSaved }: Props) {
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [usuario, setUsuario] = useState('');
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [confirmarContrasena, setConfirmarContrasena] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const esEdicion = Boolean(usuarioActual && usuarioActual.id);

  useEffect(() => {
    if (usuarioActual) {
      setNombre(usuarioActual.nombre || '');
      setApellido(usuarioActual.apellido || '');
      setUsuario(usuarioActual.usuario || '');
      setCorreo(usuarioActual.correo || '');
      setContrasena(usuarioActual.contrasena || '');
      setConfirmarContrasena(usuarioActual.contrasena || '');
    } else {
      setNombre('');
      setApellido('');
      setUsuario('');
      setCorreo('');
      setContrasena('');
      setConfirmarContrasena('');
    }
    setError('');
  }, [usuarioActual, isOpen]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!nombre.trim() || !apellido.trim()) {
      setError('Por favor ingresa nombre y apellido.');
      return;
    }

    if (!usuario.trim() || !correo.trim()) {
      setError('Por favor ingresa usuario y correo.');
      return;
    }

    if (!contrasena) {
      setError('Por favor ingresa una contraseña.');
      return;
    }

    if (contrasena !== confirmarContrasena) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setCargando(true);
    try {
      if (esEdicion && usuarioActual?.id) {
        await db.usuarios.update(usuarioActual.id, {
          nombre: nombre.trim(),
          apellido: apellido.trim(),
          usuario: usuario.trim().toLowerCase(),
          correo: correo.trim().toLowerCase(),
          contrasena,
        });
      } else {
        await db.usuarios.add({
          nombre: nombre.trim(),
          apellido: apellido.trim(),
          usuario: usuario.trim().toLowerCase(),
          correo: correo.trim().toLowerCase(),
          contrasena,
          fecha_creacion: new Date().toISOString(),
        });
      }
      onClose();
      if (onSaved) onSaved();
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-card w-full max-w-sm rounded-3xl border border-slate-200/80 shadow-2xl p-6 relative my-auto">
        <button
          onClick={onClose}
          type="button"
          className="absolute right-4 top-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-muted hover:text-primary flex items-center justify-center transition"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-primary">
            <User className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-primary">
              {esEdicion ? 'Actualizar Cuenta' : 'Registro de Administrador'}
            </h3>
            <p className="text-xs text-muted">Datos básicos de acceso a la aplicación</p>
          </div>
        </div>

        {error && (
          <div className="mb-3.5 p-2.5 rounded-xl bg-red-50 border border-red-200/60 text-xs font-semibold text-status-danger">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-primary mb-1">Nombre *</label>
              <input
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Nombre"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-primary mb-1">Apellido *</label>
              <input
                type="text"
                required
                value={apellido}
                onChange={(e) => setApellido(e.target.value)}
                placeholder="Apellido"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Usuario *</label>
            <div className="relative">
              <User className="w-4 h-4 absolute left-3 top-2.5 text-muted" />
              <input
                type="text"
                required
                value={usuario}
                onChange={(e) => setUsuario(e.target.value.replace(/\s+/g, ''))}
                placeholder="usuario"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium lowercase"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Correo *</label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-2.5 text-muted" />
              <input
                type="email"
                required
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                placeholder="tu@correo.com"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-primary mb-1">Contraseña *</label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted" />
                <input
                  type="password"
                  required
                  value={contrasena}
                  onChange={(e) => setContrasena(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-8 pr-2 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-primary mb-1">Confirmar *</label>
              <div className="relative">
                <KeyRound className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted" />
                <input
                  type="password"
                  required
                  value={confirmarContrasena}
                  onChange={(e) => setConfirmarContrasena(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-8 pr-2 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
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
              className="px-5 py-2 text-xs font-bold rounded-xl bg-primary text-white hover:bg-slate-800 transition disabled:opacity-50 shadow-xs"
            >
              {cargando ? 'Guardando...' : esEdicion ? 'Actualizar' : 'Registrar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
