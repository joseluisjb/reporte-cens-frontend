// Score de riesgo de incumplimiento por deudor (pantalla 21, RF40 y RF41) y sus parámetros (pantalla 22, RF42).
// Contrato 0.11, PROPUESTO: el backend todavía no tiene estas rutas (su `ciclo/score.py` calcula otro score,
// por obligación); con VITE_USE_MOCKS=true responden los mocks. Score: Analista. Parámetros: los lee cualquiera y
// los cambia el Administrador.
import { api, ENDPOINTS } from '../../lib/api'
import { soloFecha } from '../../lib/format'

// Las cuatro variables de la ficha de RF40, en el orden del mockup.
export const VARIABLES_SCORE = Object.freeze([
  { clave: 'vecesEnMora', api: 'veces_en_mora', nombre: 'Veces en mora', ayuda: 'Meses con mora en los últimos 12' },
  { clave: 'montoPromedio', api: 'monto_promedio', nombre: 'Monto promedio adeudado', ayuda: 'Saldo promedio de los últimos 12 meses' },
  { clave: 'tendencia', api: 'tendencia', nombre: 'Tendencia de la mora', ayuda: 'Cambio de las cuotas en mora en los últimos 3 meses' },
  { clave: 'pagosParciales', api: 'pagos_parciales', nombre: 'Pagos parciales', ayuda: 'Abonos que no cubrieron la mora en los últimos 12 meses' },
])
export const PESOS_INICIALES = Object.freeze({ vecesEnMora: 35, montoPromedio: 25, tendencia: 25, pagosParciales: 15 })
export const UMBRAL_INICIAL = 60

export const NIVEL_RIESGO = Object.freeze({
  ALTO: { texto: 'Alto', tono: 'error' },
  MEDIO: { texto: 'Medio', tono: 'aviso' },
  BAJO: { texto: 'Bajo', tono: 'ok' },
})

export const textoTendencia = (t) => (t > 0 ? `Sube ${t} ${t === 1 ? 'cuota' : 'cuotas'}` : t < 0 ? `Baja ${-t} ${t === -1 ? 'cuota' : 'cuotas'}` : 'Estable')
export const nombreVariable = (api) => VARIABLES_SCORE.find((v) => v.api === api)?.nombre ?? api

const mapPesos = (raw) => Object.fromEntries(VARIABLES_SCORE.map((v) => [v.clave, raw[v.api]]))
const aPesosApi = (pesos) => Object.fromEntries(VARIABLES_SCORE.map((v) => [v.api, Number(pesos[v.clave])]))

const mapDeudor = (raw) => ({
  nombreTitular: raw.nombre_titular,
  identificacion: raw.identificacion,
  obligaciones: raw.obligaciones.map((o) => ({ id: o.obligacion_id, numeroObligacion: o.numero_obligacion })),
  score: raw.score,
  nivel: raw.nivel,
  variables: mapPesos(raw.variables),
  factorPrincipal: nombreVariable(raw.factor_principal),
  valorMora: raw.valor_mora,
  diasMora: raw.dias_mora,
})

export async function getScore() {
  const { data } = await api.get(ENDPOINTS.score)
  return {
    fechaCorte: soloFecha(data.fecha_corte),
    umbral: data.umbral,
    pesos: mapPesos(data.pesos),
    resumen: data.resumen,
    deudores: data.deudores.map(mapDeudor),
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

// Errores del servidor → nombres del formulario.
export const mapScoreFieldErrors = (fe = {}) => ({
  ...Object.fromEntries(VARIABLES_SCORE.map((v) => [v.clave, fe[v.api]])),
  umbral: fe.umbral,
  suma: fe.non_field_errors,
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
