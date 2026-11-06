import Dexie, { type Table } from 'dexie';
import { Usuario, Cliente, Tarjeta, CategoriaDeuda, Deuda, Pago } from '../types';

export class FinanzasControlDB extends Dexie {
  usuarios!: Table<Usuario, number>;
  clientes!: Table<Cliente, number>;
  tarjetas!: Table<Tarjeta, number>;
  categorias_deuda!: Table<CategoriaDeuda, number>;
  deudas!: Table<Deuda, number>;
  pagos!: Table<Pago, number>;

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
  }
}

export const db = new FinanzasControlDB();

export async function inicializarCategoriasPorDefecto(): Promise<void> {
  const total = await db.categorias_deuda.count();
  if (total === 0) {
    await db.categorias_deuda.bulkAdd([
      { nombre: 'Préstamo de dinero' },
      { nombre: 'Compra con tarjeta' },
      { nombre: 'Pago de servicio' },
      { nombre: 'Venta / Producto' },
      { nombre: 'Otro' },
    ]);
  }
}
