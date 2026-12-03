// Score de riesgo por deudor (pantalla 21, RF40, RF41) y sus parámetros (pantalla 22, RF42) del backend simulado.
// Propuestas del contrato 0.11. El score lo ve el Analista; los parámetros los lee cualquiera y los cambia el
// Administrador. La fórmula está en mocks/datos/iteracion3.js (la del mockup de la Iteración 3).
import { http, HttpResponse } from 'msw'
import { ENDPOINTS } from '../../lib/api/endpoints'
import { db, persistir } from '../db'
import { ahoraBogotaISO, error, espera, exigirSesion, leerCuerpo, SOLO_ADMIN, SOLO_ANALISTA, url } from '../utilidades'
import { corteActual, deudores } from './cumplimiento'

const VARIABLES = [
  ['veces_en_mora', 'veces en mora'],
  ['monto_promedio', 'monto promedio'],
  ['tendencia', 'tendencia'],
  ['pagos_parciales', 'pagos parciales'],
]
const NIVELES = ['ALTO', 'MEDIO', 'BAJO']

// { pesos, umbral } del cuerpo → { valores } o { errores } (por variable; la suma en non_field_errors).
function leerParametros(cuerpo) {
  const errores = {}
  const pesos = {}
  for (const [k] of VARIABLES) {
    const v = cuerpo?.pesos?.[k]
    if (!Number.isInteger(v) || v < 0 || v > 100) errores[k] = ['Ingresa un porcentaje entero entre 0 y 100.']
    else pesos[k] = v
  }
  const umbral = cuerpo?.umbral
  if (!Number.isInteger(umbral) || umbral < 1 || umbral > 100) errores.umbral = ['El umbral debe estar entre 1 y 100.']
  if (!Object.keys(errores).length && Object.values(pesos).reduce((s, v) => s + v, 0) !== 100) errores.non_field_errors = ['Las ponderaciones deben sumar exactamente 100 %.']
  return Object.keys(errores).length ? { errores } : { valores: { pesos, umbral } }
}

export const altoRiesgo = (parametros) => deudores(parametros).filter((d) => d.nivel === 'ALTO').length

export const scoreHandlers = [
  http.get(url(ENDPOINTS.score), async ({ request }) => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const nivel = (new URL(request.url).searchParams.get('nivel') ?? '').trim()
    if (nivel && !NIVELES.includes(nivel)) return error(400, { nivel: ['Usa ALTO, MEDIO o BAJO.'] })
    const todos = deudores()
    const contar = (n) => todos.filter((d) => d.nivel === n).length
    return HttpResponse.json({
      fecha_corte: corteActual(),
      umbral: db.parametrosScore.umbral,
      pesos: db.parametrosScore.pesos,
      resumen: { alto: contar('ALTO'), medio: contar('MEDIO'), bajo: contar('BAJO') },
      deudores: nivel ? todos.filter((d) => d.nivel === nivel) : todos,
    })
  }),

  http.get(url(ENDPOINTS.parametrosScore), async () => {
    await espera()
    const { respuesta } = exigirSesion()
    return respuesta ?? HttpResponse.json(db.parametrosScore)
  }),

  http.put(url(ENDPOINTS.parametrosScore), async ({ request }) => {
    await espera()
    const { respuesta, usuario } = exigirSesion(SOLO_ADMIN)
    if (respuesta) return respuesta
    const { valores, errores } = leerParametros(await leerCuerpo(request))
    if (errores) return error(400, errores)
    const detalle = `${VARIABLES.map(([k, texto]) => `${texto} ${valores.pesos[k]} %`).join(', ')} · umbral ${valores.umbral}`
    const fecha = ahoraBogotaISO()
    db.parametrosScore = { ...valores, por_confirmar: false, actualizado_por: usuario.nombre, fecha_actualizacion: fecha }
    db.historialScore = [{ fecha, usuario: usuario.nombre, detalle: detalle.charAt(0).toUpperCase() + detalle.slice(1) }, ...db.historialScore]
    persistir()
    return HttpResponse.json(db.parametrosScore)
  }),

  http.post(url(ENDPOINTS.parametrosScoreSimular), async ({ request }) => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ADMIN)
    if (respuesta) return respuesta
    const { valores, errores } = leerParametros(await leerCuerpo(request))
    if (errores) return error(400, errores)
    return HttpResponse.json({ alto_riesgo: altoRiesgo(valores), alto_riesgo_actual: altoRiesgo(db.parametrosScore) })
  }),

  http.get(url(ENDPOINTS.parametrosScoreHistorial), async () => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ADMIN)
    return respuesta ?? HttpResponse.json(db.historialScore)
  }),
]
