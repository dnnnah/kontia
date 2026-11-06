export interface InfoCicloTarjeta {
  proximoCorte: Date;
  diasParaCorte: number;
  textoCorte: string;
  proximoPago: Date;
  diasParaPago: number;
  textoPago: string;
  alertaCorte: boolean;
  alertaPago: boolean;
  esCorteHoy: boolean;
  esPagoHoy: boolean;
}

export function diasEnMes(anio: number, mesIndex: number): number {
  return new Date(anio, mesIndex + 1, 0).getDate();
}

export function ajustarDiaAlMes(anio: number, mesIndex: number, diaDeseado: number): number {
  const maxDias = diasEnMes(anio, mesIndex);
  return Math.min(Math.max(1, diaDeseado), maxDias);
}

export function formatearFechaCorta(fecha: Date): string {
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
  }).format(fecha);
}

export function diferenciaEnDias(desde: Date, hasta: Date): number {
  const d1 = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate());
  const d2 = new Date(hasta.getFullYear(), hasta.getMonth(), hasta.getDate());
  const msPorDia = 1000 * 60 * 60 * 24;
  return Math.round((d2.getTime() - d1.getTime()) / msPorDia);
}

export function calcularCicloTarjeta(
  diaCorte: number,
  diaLimitePago?: number,
  fechaReferencia: Date = new Date()
): InfoCicloTarjeta {
  const anioActual = fechaReferencia.getFullYear();
  const mesActual = fechaReferencia.getMonth();
  const diaActual = fechaReferencia.getDate();

  const diaCorteAjustadoActual = ajustarDiaAlMes(anioActual, mesActual, diaCorte);
  const fechaCorteMesActual = new Date(anioActual, mesActual, diaCorteAjustadoActual);

  // 1. Determinar próximo día de corte
  let proximoCorte: Date;
  let corteCicloPrevio: Date;

  if (diaActual <= diaCorteAjustadoActual) {
    proximoCorte = fechaCorteMesActual;
    const mesPrevio = mesActual === 0 ? 11 : mesActual - 1;
    const anioPrevio = mesActual === 0 ? anioActual - 1 : anioActual;
    const diaCortePrevio = ajustarDiaAlMes(anioPrevio, mesPrevio, diaCorte);
    corteCicloPrevio = new Date(anioPrevio, mesPrevio, diaCortePrevio);
  } else {
    const mesSiguiente = mesActual === 11 ? 0 : mesActual + 1;
    const anioSiguiente = mesActual === 11 ? anioActual + 1 : anioActual;
    const diaCorteSiguiente = ajustarDiaAlMes(anioSiguiente, mesSiguiente, diaCorte);
    proximoCorte = new Date(anioSiguiente, mesSiguiente, diaCorteSiguiente);
    corteCicloPrevio = fechaCorteMesActual;
  }

  // 2. Determinar fecha límite de pago
  // En México, si no se especifica día límite, suelen ser 20 días naturales después del corte.
  function calcularFechaPagoDeCorte(fechaCorte: Date): Date {
    if (diaLimitePago && diaLimitePago >= 1 && diaLimitePago <= 31) {
      if (diaLimitePago > diaCorte) {
        // En el mismo mes del corte
        const anio = fechaCorte.getFullYear();
        const mes = fechaCorte.getMonth();
        const dia = ajustarDiaAlMes(anio, mes, diaLimitePago);
        return new Date(anio, mes, dia);
      } else {
        // En el mes siguiente al corte
        const anio = fechaCorte.getMonth() === 11 ? fechaCorte.getFullYear() + 1 : fechaCorte.getFullYear();
        const mes = fechaCorte.getMonth() === 11 ? 0 : fechaCorte.getMonth() + 1;
        const dia = ajustarDiaAlMes(anio, mes, diaLimitePago);
        return new Date(anio, mes, dia);
      }
    } else {
      // 20 días naturales después del corte
      const fecha = new Date(fechaCorte);
      fecha.setDate(fecha.getDate() + 20);
      return fecha;
    }
  }

  const pagoCicloPrevio = calcularFechaPagoDeCorte(corteCicloPrevio);
  const pagoProximoCiclo = calcularFechaPagoDeCorte(proximoCorte);

  // Si la fecha límite del corte previo aún no ha pasado (o es hoy), ese es el pago más inmediato y relevante
  let proximoPago: Date;
  if (diferenciaEnDias(fechaReferencia, pagoCicloPrevio) >= 0) {
    proximoPago = pagoCicloPrevio;
  } else {
    proximoPago = pagoProximoCiclo;
  }

  const diasParaCorte = diferenciaEnDias(fechaReferencia, proximoCorte);
  const diasParaPago = diferenciaEnDias(fechaReferencia, proximoPago);

  return {
    proximoCorte,
    diasParaCorte,
    textoCorte: `${formatearFechaCorta(proximoCorte)} (${diasParaCorte === 0 ? 'hoy' : `${diasParaCorte} días`})`,
    proximoPago,
    diasParaPago,
    textoPago: `${formatearFechaCorta(proximoPago)} (${diasParaPago === 0 ? 'hoy' : `${diasParaPago} días`})`,
    alertaCorte: diasParaCorte >= 0 && diasParaCorte <= 4,
    alertaPago: diasParaPago >= 0 && diasParaPago <= 4,
    esCorteHoy: diasParaCorte === 0,
    esPagoHoy: diasParaPago === 0,
  };
}
