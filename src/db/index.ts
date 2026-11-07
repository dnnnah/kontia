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

export async function inicializarCategoriasPorDefecto(usuarioId?: number): Promise<void> {
  const total = await db.categorias_deuda.count();
  if (total === 0) {
    await db.categorias_deuda.bulkAdd([
      { nombre: 'Préstamo de dinero', usuario_id: usuarioId, uuid: crypto.randomUUID() },
      { nombre: 'Compra con tarjeta', usuario_id: usuarioId, uuid: crypto.randomUUID() },
      { nombre: 'Pago de servicio', usuario_id: usuarioId, uuid: crypto.randomUUID() },
      { nombre: 'Venta / Producto', usuario_id: usuarioId, uuid: crypto.randomUUID() },
      { nombre: 'Otro', usuario_id: usuarioId, uuid: crypto.randomUUID() },
    ]);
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
