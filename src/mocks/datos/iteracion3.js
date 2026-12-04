// Datos FICTICIOS y reglas de la Iteración 3 (HU-E) del backend simulado, tomados de los mockups de la
// Iteración 3 (NexoVolt_Mockups_Iteracion3.html, pantallas 16 a 23) con las reglas legales de la guía
// (docs/CAMBIOS_GUIA_TU.md): aviso previo con 20 días calendario (C-39) y revisión jurídica a los 18 meses
// y a los 8 años desde la exigibilidad (C-41). Nombres, números y valores son inventados.

// ── Fechas ──
const MS_DIA = 86400000
export const sumarDias = (iso, dias) => new Date(Date.parse(`${iso}T12:00:00Z`) + dias * MS_DIA).toISOString().slice(0, 10)
export const diasEntre = (desde, hasta) => Math.round((Date.parse(hasta) - Date.parse(desde)) / MS_DIA)
// Último día del mes siguiente al de `iso` (el próximo corte mensual).
export function finDelMesSiguiente(iso) {
  const [a, m] = iso.split('-').map(Number)
  const ultimo = new Date(Date.UTC(a, m + 1, 0))
  return ultimo.toISOString().slice(0, 10)
}
export const mesesEntre = (desde, hasta) => Math.floor(diasEntre(desde, hasta) / 30.44)
// `iso` más `meses` meses de calendario; si el día no existe en ese mes, el último del mes (31/01 + 1 → 28/02).
// Como `_agregar_meses` del backend (DF-06).
export function sumarMeses(iso, meses) {
  const [a, m, d] = iso.split('-').map(Number)
  const indice = a * 12 + (m - 1) + meses
  const anio = Math.floor(indice / 12)
  const mes = (indice % 12) + 1
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate()
  return `${anio}-${String(mes).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`
}

// ── Aviso previo al deudor (RF36, RF37) ──
export const PLAZO_AVISO_DIAS = 20 // guía C-39 (Ley 2157); parámetro PLAZO_AVISO_PREVIO

// Avisos enviados (los del mockup; la carta del 2262-3318 se registró a mano tras el rebote del correo).
// El del 2261-8820 se movió al 08/09 para que, con 20 días, el corte del 30/09 no retenga nada.
export const avisosIniciales = () => [
  { id: 1, numero: '2257-4156', fecha: '2026-09-10', medio: 'CORREO', estado: 'ENTREGADO', enviado_por: null },
  { id: 2, numero: '2258-7731', fecha: '2026-08-15', medio: 'CORREO', estado: 'ENTREGADO', enviado_por: null },
  { id: 3, numero: '2260-5543', fecha: '2026-06-12', medio: 'SMS', estado: 'ENTREGADO', enviado_por: null },
  { id: 4, numero: '2261-8820', fecha: '2026-09-08', medio: 'CORREO', estado: 'ENTREGADO', enviado_por: null },
  { id: 5, numero: '2262-3318', fecha: '2026-08-25', medio: 'CORREO', estado: 'REBOTADO', enviado_por: null },
  { id: 6, numero: '2262-3318', fecha: '2026-08-28', medio: 'CARTA', estado: 'ENTREGADO', enviado_por: 'Diana Niño' },
  { id: 7, numero: '2250-0987', fecha: '2026-04-29', medio: 'CORREO', estado: 'ENTREGADO', enviado_por: null },
  { id: 8, numero: '2244-6410', fecha: '2026-02-04', medio: 'CARTA', estado: 'ENTREGADO', enviado_por: 'Carlos Sánchez' },
  // Financiación que entra en el corte del 31/10: el aviso salió tarde para ese corte.
  { id: 9, numero: '2267-3361', fecha: '2026-10-20', medio: 'CORREO', estado: 'ENVIADO', enviado_por: 'Juan Pérez' },
]

// Contacto enmascarado de cada medio (RF37). Las obligaciones sin celular registrado no aceptan SMS.
export const SIN_CELULAR = new Set(['2263-9004', '2271-5502', '2266-7745'])
export function contactoDe(numero, titular, medio) {
  const digitos = numero.replace(/\D/g, '')
  if (medio === 'SMS') return `3•• ••• ${digitos.slice(-4)}`
  if (medio === 'CORREO') return `${titular.charAt(0).toLowerCase()}•••••@example.com`
  return `Dirección registrada en el sistema comercial (•••${digitos.slice(-2)})`
}

// Situación del aviso de una obligación en mora para un corte: A_TIEMPO, FUERA_DE_PLAZO, REBOTADO o SIN_AVISO.
export function situacionAviso(avisos, fechaCorte, plazo = PLAZO_AVISO_DIAS) {
  const limite = sumarDias(fechaCorte, -plazo)
  const ordenados = [...avisos].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id)
  const validos = ordenados.filter((a) => a.estado !== 'REBOTADO')
  const aTiempo = validos.find((a) => a.fecha <= limite)
  if (aTiempo) return { situacion: 'A_TIEMPO', aviso: aTiempo, puedeReportarDesde: sumarDias(aTiempo.fecha, plazo) }
  if (validos[0]) return { situacion: 'FUERA_DE_PLAZO', aviso: validos[0], puedeReportarDesde: sumarDias(validos[0].fecha, plazo) }
  if (ordenados[0]) return { situacion: 'REBOTADO', aviso: ordenados[0], puedeReportarDesde: null }
  return { situacion: 'SIN_AVISO', aviso: null, puedeReportarDesde: null }
}

// ── Revisión jurídica (guía C-41) ──
// Financiaciones que el sistema comercial ya trae para el próximo corte y que entrarían en primer reporte
// negativo con la exigibilidad muy antigua. No son obligaciones de NexoVolt todavía (sin id).
export const CASOS_SISTEMA_COMERCIAL = [
  { numero: '2238-1145', titular: 'Comercializadora Andina Ltda.', fecha_exigibilidad: '2018-03-08', valor_mora: 540000 },
  { numero: '2239-5520', titular: 'Distribuidora El Zulia', fecha_exigibilidad: '2024-12-15', valor_mora: 1385000 },
]
export function alertaJuridica({ fechaExigibilidad, reportadaEnNegativo, enMora }, fechaCorte) {
  if (!fechaExigibilidad || !enMora) return null
  // DF-06: fechas de calendario, no meses truncados de 30,44 días (18 meses y un día ya es tardío).
  if (fechaCorte >= sumarMeses(fechaExigibilidad, 96)) return 'DATO_CADUCADO'
  if (!reportadaEnNegativo && fechaCorte > sumarMeses(fechaExigibilidad, 18)) return 'PRIMER_REPORTE_TARDIO'
  return null
}

// ── Score de riesgo por deudor (RF40–RF42) ──
export const PESOS_INICIALES = Object.freeze({ veces_en_mora: 35, monto_promedio: 25, tendencia: 25, pagos_parciales: 15 })
export const UMBRAL_INICIAL = 60
// Variables de los últimos 12 meses por deudor (las del mockup).
export const VARIABLES_SCORE = {
  'Carlos Andrés Rueda': { veces_en_mora: 2, monto_promedio: 1300000, tendencia: 1, pagos_parciales: 1 },
  'María Fernanda Ortiz': { veces_en_mora: 4, monto_promedio: 860000, tendencia: 1, pagos_parciales: 3 },
  'Diana Patricia Niño': { veces_en_mora: 7, monto_promedio: 3100000, tendencia: 3, pagos_parciales: 2 },
  'Luis Fernando Cáceres': { veces_en_mora: 1, monto_promedio: 520000, tendencia: 1, pagos_parciales: 0 },
  'Centro Educativo Las Palmas': { veces_en_mora: 3, monto_promedio: 1900000, tendencia: 1, pagos_parciales: 2 },
  'Hotel Mirador Cúcuta': { veces_en_mora: 9, monto_promedio: 5400000, tendencia: 2, pagos_parciales: 4 },
  'Transportes Catatumbo S.A.S.': { veces_en_mora: 12, monto_promedio: 3000000, tendencia: 0, pagos_parciales: 5 },
  'Ferretería La Esquina': { veces_en_mora: 0, monto_promedio: 1450000, tendencia: 0, pagos_parciales: 0 },
  'Inversiones Pamplona S.A.S.': { veces_en_mora: 5, monto_promedio: 4400000, tendencia: -2, pagos_parciales: 3 },
}
// Normalización a 0–100 (topes del mockup, por confirmar con CENS).
export const normalizar = (v) => ({
  veces_en_mora: Math.min(v.veces_en_mora / 12, 1) * 100,
  monto_promedio: Math.min(v.monto_promedio / 3000000, 1) * 100,
  tendencia: Math.max(0, Math.min(1, (v.tendencia + 3) / 6)) * 100,
  pagos_parciales: Math.min(v.pagos_parciales / 6, 1) * 100,
})
export const scoreDeudor = (variables, pesos) => {
  const n = normalizar(variables)
  return Math.round(Object.keys(PESOS_INICIALES).reduce((suma, k) => suma + (n[k] * pesos[k]) / 100, 0))
}
export const nivelDe = (score, umbral) => (score >= umbral ? 'ALTO' : score >= umbral - 25 ? 'MEDIO' : 'BAJO')
export function factorPrincipal(variables, pesos) {
  const n = normalizar(variables)
  return Object.keys(PESOS_INICIALES).sort((a, b) => n[b] * pesos[b] - n[a] * pesos[a])[0]
}

// ── Evolución mensual de la cartera (RF38): los cortes anteriores al 30/09 (los del mockup) ──
export const HISTORIA_CARTERA = [
  ['2026-01-31', 1120000, 24810000, 8],
  ['2026-02-28', 1340000, 25230000, 9],
  ['2026-03-31', 1610000, 26020000, 10],
  ['2026-04-30', 1950000, 27140000, 10],
  ['2026-05-31', 2480000, 27620000, 11],
  ['2026-06-30', 3620000, 28050000, 11],
  ['2026-07-31', 4910000, 28400000, 12],
  ['2026-08-31', 5870000, 27900000, 12],
].map(([fecha_corte, valor_mora, saldo, obligaciones]) => ({ fecha_corte, valor_mora, saldo, obligaciones }))

// ── Reportes complementarios (RF33) ──
export const TIPOS_REPORTE = [
  ['RESUMEN_CARTERA', 'Resumen de cartera', 'Obligaciones, saldo y mora por estado y por edad de mora'],
  ['INCONSISTENCIAS', 'Obligaciones con inconsistencias', 'Cambios rechazados, validaciones del corte y respuestas de TransUnion'],
  ['OBLIGACIONES_EN_MORA', 'Obligaciones en mora', 'Valor en mora, días, edad y cuotas en mora de cada obligación'],
  ['DEUDORES_ALTO_RIESGO', 'Deudores de alto riesgo', 'Score, nivel y variables de los deudores sobre el umbral'],
  ['AVISOS_PREVIOS', 'Avisos previos al deudor', 'Fecha, medio, contacto y estado de cada aviso enviado'],
  ['REVISION_JURIDICA', 'Revisión jurídica', 'Obligaciones con alerta jurídica y el concepto registrado'],
].map(([tipo, nombre, descripcion]) => ({ tipo, nombre, descripcion }))
export const NOMBRE_HISTORICO = 'Histórico de la obligación'

export const reportesComplementariosIniciales = () => [
  { id: 2, tipo: 'RESUMEN_CARTERA', nombre: 'Resumen de cartera', corte_id: 2, fecha_corte: '2026-09-30', obligacion_id: null, formato: 'PDF', filas: 5, generado_por: 'Juan Pérez', fecha_generacion: '2026-09-30T11:10:00-05:00' },
  { id: 1, tipo: 'OBLIGACIONES_EN_MORA', nombre: 'Obligaciones en mora', corte_id: 1, fecha_corte: '2026-08-31', obligacion_id: null, formato: 'XLSX', filas: 6, generado_por: 'Carlos Sánchez', fecha_generacion: '2026-09-16T15:42:00-05:00' },
]
