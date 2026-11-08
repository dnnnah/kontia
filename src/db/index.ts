import Dexie, { type Table } from 'dexie';
import { Usuario, Cliente, Tarjeta, CategoriaDeuda, Deuda, Pago, EliminacionPendiente } from '../types';

export class FinanzasControlDB extends Dexie {
  usuarios!: Table<Usuario, number>;
  clientes!: Table<Cliente, number>;
  tarjetas!: Table<Tarjeta, number>;
  categorias_deuda!: Table<CategoriaDeuda, number>;
  deudas!: Table<Deuda, number>;
  pagos!: Table<Pago, number>;
  eliminaciones_pendientes!: Table<EliminacionPendiente, number>;

  constructor() {
    super('FinanzasControlDB');
    this.version(1).stores({
      usuarios: '++id, nombre',
      clientes: '++id, nombre, tipo_cliente, token_compartir, fecha_creacion',
      tarjetas: '++id, nombre_banco, tipo_tarjeta, alias_tarjeta, dia_corte, dia_limite_pago',
      categorias_deuda: '++id, nombre',
      deudas: '++id, cliente_id, categoria_id, tarjeta_id, fecha_registro, fecha_limite_pago',
      pagos: '++id, cliente_id, metodo_pago, fecha_pago',
    });

    this.version(2).stores({
      usuarios: '++id, nombre, usuario, correo',
      clientes: '++id, usuario_id, nombre, tipo_cliente, token_compartir, fecha_creacion',
      tarjetas: '++id, usuario_id, nombre_banco, tipo_tarjeta, alias_tarjeta, dia_corte, dia_limite_pago',
      categorias_deuda: '++id, usuario_id, nombre',
      deudas: '++id, cliente_id, categoria_id, tarjeta_id, fecha_registro, fecha_limite_pago',
      pagos: '++id, cliente_id, metodo_pago, fecha_pago',
    });

    // Versión 3: Soporte para UUIDs estables y cola de eliminaciones offline (P1-6)
    this.version(3).stores({
      usuarios: '++id, nombre, usuario, correo',
      clientes: '++id, uuid, usuario_id, nombre, tipo_cliente, token_compartir, fecha_creacion',
      tarjetas: '++id, uuid, usuario_id, nombre_banco, tipo_tarjeta, alias_tarjeta, dia_corte, dia_limite_pago',
      categorias_deuda: '++id, uuid, usuario_id, nombre',
      deudas: '++id, uuid, cliente_id, categoria_id, tarjeta_id, fecha_registro, fecha_limite_pago',
      pagos: '++id, uuid, cliente_id, metodo_pago, fecha_pago',
      eliminaciones_pendientes: '++id, tabla, uuid, fecha',
    });
  }
}

export const db = new FinanzasControlDB();

export async function inicializarCategoriasPorDefecto(_usuarioId?: number): Promise<void> {
  // Se eliminan los conceptos preestablecidos: ahora solo existen conceptos creados dinámicamente por el usuario
  const preestablecidos = ['Préstamo de dinero', 'Compra con tarjeta', 'Pago de servicio', 'Venta / Producto', 'Otro'];
  const existentes = await db.categorias_deuda.toArray();
  const aEliminar = existentes.filter((c) => preestablecidos.includes(c.nombre)).map((c) => c.id!).filter(Boolean);
  if (aEliminar.length > 0) {
    await db.categorias_deuda.bulkDelete(aEliminar);
  }
}

/**
 * Elimina los conceptos asociados a un cliente una vez que su cuenta ha sido pagada en su totalidad
 */
export async function purgarConceptosCuentaPagada(clienteId: number): Promise<void> {
  const deudasCliente = await db.deudas.where('cliente_id').equals(clienteId).toArray();
  const pagosCliente = await db.pagos.where('cliente_id').equals(clienteId).toArray();
  const totalDeuda = deudasCliente.reduce((acc, d) => acc + (d.monto_total || 0), 0);
  const totalPagado = pagosCliente.reduce((acc, p) => acc + (p.monto || 0), 0);

  if (totalDeuda > 0 && totalPagado >= totalDeuda) {
    // Eliminar las categorías/conceptos asociadas que ya no tengan deudas pendientes
    const categoriaIds = deudasCliente.map((d) => d.categoria_id).filter((id): id is number => Boolean(id));
    for (const catId of categoriaIds) {
      const otrasDeudas = await db.deudas.where('categoria_id').equals(catId).toArray();
      const otrasPendientes = otrasDeudas.filter((d) => d.cliente_id !== clienteId);
      if (otrasPendientes.length === 0) {
        await db.categorias_deuda.delete(catId);
      }
    }
    // Eliminar las deudas liquidadas del cliente para mantener limpia la cuenta
    await db.deudas.where('cliente_id').equals(clienteId).delete();
    await db.pagos.where('cliente_id').equals(clienteId).delete();
  }
}

/**
 * Limpia todas las tablas operativas de la sesión local en Dexie (clientes, deudas, pagos, tarjetas, categorías)
 * para evitar mezclar datos entre distintas cuentas en el mismo navegador o dispositivo.
 */
export async function limpiarDatosLocalesSesion(): Promise<void> {
  await Promise.all([
    db.clientes.clear(),
    db.tarjetas.clear(),
    db.categorias_deuda.clear(),
    db.deudas.clear(),
    db.pagos.clear(),
    db.eliminaciones_pendientes.clear(),
  ]);
}

export const USUARIO_PRUEBA_LOCAL: Usuario = {
  nombre: 'Usuario',
  apellido: 'Prueba',
  usuario: 'prueba',
  correo: 'prueba@kontia.local',
  contrasena: 'prueba',
  es_local: true,
  fecha_creacion: '2026-01-01T00:00:00.000Z',
};

/**
 * Asegura la existencia de la cuenta de prueba exclusivamente local en Dexie (IndexedDB)
 */
export async function asegurarCuentaPruebaLocal(): Promise<Usuario> {
  const existentes = await db.usuarios.toArray();
  const usuarioPrueba = existentes.find(
    (u) => u.usuario === 'prueba' || u.correo === 'prueba@kontia.local'
  );

  if (usuarioPrueba) {
    if (!usuarioPrueba.contrasena || !usuarioPrueba.es_local) {
      await db.usuarios.update(usuarioPrueba.id!, {
        contrasena: 'prueba',
        es_local: true,
      });
      usuarioPrueba.contrasena = 'prueba';
      usuarioPrueba.es_local = true;
    }
    return usuarioPrueba;
  }

  const id = await db.usuarios.add(USUARIO_PRUEBA_LOCAL);
  return { ...USUARIO_PRUEBA_LOCAL, id: Number(id) };
}
