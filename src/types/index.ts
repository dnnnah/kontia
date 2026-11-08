export type TipoDeuda =
  | 'Préstamo personal'
  | 'Compra con tarjeta'
  | 'Servicio compartido'
  | 'Venta / Negocio'
  | 'Familiar'
  | 'Otro';

export type MetodoPago = 'efectivo' | 'transferencia';

export type TipoTarjeta = 'credito' | 'debito';

export type RedPago = 'visa' | 'mastercard' | 'amex';

export type BancoId =
  | 'nu'
  | 'bbva'
  | 'santander'
  | 'citibanamex'
  | 'banorte'
  | 'heybanco'
  | 'mercadopago'
  | 'hsbc'
  | 'otro';

export interface Usuario {
  id?: number;
  nombre: string;
  apellido: string;
  usuario: string; // Nombre de usuario para login
  correo: string;  // Correo para recuperación de contraseña
  contrasena?: string; // Opcional, nunca almacenado en texto plano en la sesión activa
  token?: string;     // Token de sesión autenticado firmado por el servidor
  hash_local?: string; // Verificador criptográfico local para autenticación offline segura
  es_local?: boolean;  // Indica si la cuenta es estrictamente local (modo prueba/offline)
  fecha_creacion: string;
}

export interface Cliente {
  id?: number;
  uuid?: string;
  usuario_id?: number;
  nombre: string;
  telefono: string;
  tipo_deuda: TipoDeuda | string;
  tipo_cliente?: string;
  token_compartir: string;
  fecha_creacion: string;
}

export interface CategoriaDeuda {
  id?: number;
  uuid?: string;
  usuario_id?: number;
  nombre: string;
  pago_predeterminado?: number;
}

export interface Tarjeta {
  id?: number;
  uuid?: string;
  usuario_id?: number;
  nombre_banco: string;
  banco_id?: BancoId;
  tipo_tarjeta: TipoTarjeta;
  alias_tarjeta: string;
  red_pago?: RedPago;
  ultimos_digitos?: string;
  tipo_servicio?: string;
  dia_corte?: number;
  dia_limite_pago?: number;
  fecha_creacion: string;
}

export interface Deuda {
  id?: number;
  uuid?: string;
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
  uuid?: string;
  cliente_id: number;
  deuda_id?: number;
  monto: number;
  metodo_pago: MetodoPago;
  fecha_pago: string;
  descripcion?: string;
  fecha_creacion: string;
}

export interface EliminacionPendiente {
  id?: number;
  tabla: 'deudas' | 'pagos' | 'clientes' | 'tarjetas';
  uuid: string;
  fecha: string;
}

export interface ResumenFinancieroCliente {
  totalDeuda: number;
  totalPagado: number;
  saldoPendiente: number;
  estaSaldada: boolean;
}

export interface ResumenTarjeta {
  totalDeuda: number;
  totalPagado: number;
  saldoPendiente: number;
}

export interface MetricasDesgloseMetodo {
  total: number;
  cantidad: number;
  porcentaje: number;
}

export interface DesgloseMetodosPago {
  efectivo: MetricasDesgloseMetodo;
  transferencia: MetricasDesgloseMetodo;
  totalGeneral: number;
}

export interface MetricasDashboard {
  totalClientes: number;
  deudaTotalHistorica: number;
  totalPagadoGeneral: number;
  adeudoPendienteGeneral: number;
}
