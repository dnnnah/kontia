export type TipoCliente = 'Familia' | 'Amigos' | 'Conocidos' | 'Tienda en línea' | 'Trabajo' | 'Otro';

export type MetodoPago = 'efectivo' | 'transferencia';

export type TipoTarjeta = 'credito' | 'debito';

export interface Cliente {
  id?: number;
  nombre: string;
  telefono: string;
  tipo_cliente: TipoCliente | string;
  token_compartir: string;
  fecha_creacion: string;
}

export interface CategoriaDeuda {
  id?: number;
  nombre: string;
}

export interface Tarjeta {
  id?: number;
  nombre_banco: string;
  tipo_tarjeta: TipoTarjeta;
  alias_tarjeta: string;
  tipo_servicio?: string;
  dia_corte?: number;
  dia_limite_pago?: number;
  fecha_creacion: string;
}

export interface Deuda {
  id?: number;
  cliente_id: number;
  categoria_id?: number;
  tarjeta_id?: number;
  monto_total: number;
  descripcion: string;
  fecha_registro: string;
  fecha_limite_pago?: string;
  fecha_creacion: string;
}

export interface Pago {
  id?: number;
  cliente_id: number;
  monto: number;
  metodo_pago: MetodoPago;
  fecha_pago: string;
  descripcion?: string;
  fecha_creacion: string;
}

export interface ResumenFinancieroCliente {
  totalDeuda: number;
  totalPagado: number;
  saldoPendiente: number;
  estaSaldada: boolean;
}

export interface MetricasDashboard {
  totalClientes: number;
  deudaTotalHistorica: number;
  totalPagadoGeneral: number;
  adeudoPendienteGeneral: number;
}
