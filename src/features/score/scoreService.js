// Score de riesgo de incumplimiento por deudor (pantalla 21, RF40 y RF41) y sus parámetros (pantalla 22, RF42).
// Contrato 0.12 = lo que responde el backend (`ciclo/score_servicios.py`, `parametros/views.py`). El score no trae
// las obligaciones ni la mora de cada deudor; el resumen por nivel y la variable que más pesa se calculan aquí.
// Score: Analista. Parámetros: los leen los dos roles y los cambia el Administrador.
import { api, ENDPOINTS } from '../../lib/api'
import { soloFecha } from '../../lib/format'

// Las cuatro variables de la ficha de RF40, en el orden del mockup. `peso` es la clave en los parámetros y
// `variable` la clave en el score de cada deudor (el backend las nombra distinto).
export const VARIABLES_SCORE = Object.freeze([
  { clave: 'vecesEnMora', peso: 'veces_mora', variable: 'veces_en_mora', nombre: 'Veces en mora', ayuda: 'Meses con mora en los últimos 12' },
  { clave: 'montoPromedio', peso: 'monto_promedio', variable: 'monto_promedio_adeudado', nombre: 'Monto promedio adeudado', ayuda: 'Saldo promedio de los últimos 12 meses' },
  { clave: 'tendencia', peso: 'tendencia', variable: 'tendencia_cuotas', nombre: 'Tendencia de la mora', ayuda: 'Cambio de las cuotas en mora en los últimos 3 meses' },
  { clave: 'pagosParciales', peso: 'pagos_parciales', variable: 'pagos_parciales', nombre: 'Pagos parciales', ayuda: 'Abonos que no cubrieron la mora en los últimos 12 meses' },
])
export const PESOS_INICIALES = Object.freeze({ vecesEnMora: 35, montoPromedio: 25, tendencia: 25, pagosParciales: 15 })
export const UMBRAL_INICIAL = 60

export const NIVEL_RIESGO = Object.freeze({
  ALTO: { texto: 'Alto', tono: 'error' },
  MEDIO: { texto: 'Medio', tono: 'aviso' },
  BAJO: { texto: 'Bajo', tono: 'ok' },
})

// El backend calcula el score con dos decimales (12.71 → '12,71').
export const formatearScore = (valor) => Number(valor).toLocaleString('es-CO', { maximumFractionDigits: 2 })

export const textoTendencia = (t) => (t > 0 ? `Sube ${t} ${t === 1 ? 'cuota' : 'cuotas'}` : t < 0 ? `Baja ${-t} ${t === -1 ? 'cuota' : 'cuotas'}` : 'Estable')
export const nombreVariable = (clave) => VARIABLES_SCORE.find((v) => v.clave === clave)?.nombre ?? clave

const mapPesos = (raw) => Object.fromEntries(VARIABLES_SCORE.map((v) => [v.clave, raw[v.peso]]))
const aPesosApi = (pesos) => Object.fromEntries(VARIABLES_SCORE.map((v) => [v.peso, Number(pesos[v.clave])]))

// Cada variable llevada a 0..1 con los topes del backend (`ciclo/score.py`): 12 meses, $3.000.000, ±3 cuotas y 6 pagos.
const PROPORCION = {
  vecesEnMora: (v) => Math.min(v / 12, 1),
  montoPromedio: (v) => Math.min(v / 3000000, 1),
  tendencia: (v) => (Math.max(-3, Math.min(v, 3)) + 3) / 6,
  pagosParciales: (v) => Math.min(v / 6, 1),
}

// La variable que más puntos aporta al score (peso × proporción); en empate, la primera del mockup.
export function factorPrincipal(variables, pesos) {
  let mejor = null
  for (const { clave } of VARIABLES_SCORE) {
    const aporte = (pesos[clave] ?? 0) * PROPORCION[clave](Number(variables[clave]) || 0)
    if (mejor === null || aporte > mejor.aporte) mejor = { clave, aporte }
  }
  return nombreVariable(mejor.clave)
}

const mapDeudor = (raw, pesos) => {
  const variables = Object.fromEntries(VARIABLES_SCORE.map((v) => [v.clave, raw.variables[v.variable]]))
  return {
    nombreTitular: raw.nombre_deudor,
    identificacion: raw.numero_identificacion,
    score: Number(raw.score),
    nivel: raw.nivel,
    variables,
    factorPrincipal: factorPrincipal(variables, pesos),
  }
}

export async function getScore() {
  const [{ data }, parametros] = await Promise.all([api.get(ENDPOINTS.score), getScoreParams()])
  const deudores = data.resultados.map((d) => mapDeudor(d, parametros.pesos))
  const contar = (nivel) => deudores.filter((d) => d.nivel === nivel).length
  return {
    fechaCorte: soloFecha(data.fecha_corte),
    umbral: data.umbral,
    pesos: parametros.pesos,
    resumen: { alto: contar('ALTO'), medio: contar('MEDIO'), bajo: contar('BAJO') },
    deudores,
  }
}

const mapParametros = (raw) => ({
  pesos: mapPesos(raw.pesos),
  umbral: raw.umbral,
  porConfirmar: raw.por_confirmar,
  actualizadoPor: raw.actualizado_por ?? null,
  fechaActualizacion: raw.fecha_actualizacion ? new Date(raw.fecha_actualizacion) : null,
})

export async function getScoreParams() {
  const { data } = await api.get(ENDPOINTS.parametrosScore)
  return mapParametros(data)
}

// { pesos: { vecesEnMora, montoPromedio, tendencia, pagosParciales }, umbral } (números o textos de números).
export async function saveScoreParams({ pesos, umbral }) {
  const { data } = await api.put(ENDPOINTS.parametrosScore, { pesos: aPesosApi(pesos), umbral: Number(umbral) })
  return mapParametros(data)
}

// Cuántos deudores quedarían en alto riesgo → { altoRiesgo, altoRiesgoActual }. No guarda nada.
export async function simulateScoreParams({ pesos, umbral }) {
  const { data } = await api.post(ENDPOINTS.parametrosScoreSimular, { pesos: aPesosApi(pesos), umbral: Number(umbral) })
  return { altoRiesgo: data.alto_riesgo, altoRiesgoActual: data.alto_riesgo_actual }
}

export async function getScoreHistory() {
  const { data } = await api.get(ENDPOINTS.parametrosScoreHistorial)
  return data.map((h) => ({ fecha: new Date(h.fecha), usuario: h.usuario, detalle: h.detalle }))
}

// Errores del servidor → nombres del formulario. El backend anida los de las ponderaciones bajo `pesos`, y
// `ApiError` los junta en un solo texto: se muestran junto a la suma.
export const mapScoreFieldErrors = (fe = {}) => ({
  umbral: fe.umbral,
  suma: fe.pesos ?? fe.non_field_errors,
})

// Validación del formulario (los valores llegan como texto).
export function validarParametros(v) {
  const errores = {}
  let suma = 0
  for (const { clave } of VARIABLES_SCORE) {
    const texto = String(v[clave]).trim()
    const n = Number(texto)
    if (!/^\d{1,3}$/.test(texto) || n > 100) errores[clave] = 'Ingresa un porcentaje entero entre 0 y 100.'
    else suma += n
  }
  const umbral = String(v.umbral).trim()
  if (!/^\d{1,3}$/.test(umbral) || Number(umbral) < 1 || Number(umbral) > 100) errores.umbral = 'El umbral debe estar entre 1 y 100.'
  if (!Object.keys(errores).length && suma !== 100) errores.suma = 'Las ponderaciones deben sumar exactamente 100 %.'
  return errores
}
