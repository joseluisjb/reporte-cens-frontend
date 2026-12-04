// Score de riesgo por deudor (pantalla 21, RF40, RF41) y sus parámetros (pantalla 22, RF42) del backend simulado,
// con las formas del contrato 0.12 (las del backend). El score lo ve el Analista; los parámetros los leen los dos
// roles y los cambia el Administrador. La fórmula está en mocks/datos/iteracion3.js. En la base simulada las
// ponderaciones se guardan con `veces_en_mora`; hacia afuera se llaman `veces_mora`, como en el backend.
import { http, HttpResponse } from 'msw'
import { ENDPOINTS } from '../../lib/api/endpoints'
import { db, persistir } from '../db'
import { ahoraBogotaISO, error, espera, exigirSesion, leerCuerpo, SOLO_ADMIN, SOLO_ANALISTA, url } from '../utilidades'
import { corteActual, deudores } from './cumplimiento'

const VARIABLES = [
  ['veces_mora', 'veces en mora'],
  ['monto_promedio', 'monto promedio'],
  ['tendencia', 'tendencia'],
  ['pagos_parciales', 'pagos parciales'],
]
const NIVELES = ['ALTO', 'MEDIO', 'BAJO']

// { pesos, umbral } del cuerpo → { valores } (pesos con las claves de la base simulada) o { errores }, anidados
// bajo `pesos` como los devuelve el serializador del backend.
function leerParametros(cuerpo) {
  const erroresPesos = {}
  const pesos = {}
  for (const [k] of VARIABLES) {
    const v = cuerpo?.pesos?.[k]
    if (!Number.isInteger(v) || v < 0 || v > 100) erroresPesos[k] = ['Ingresa un porcentaje entero entre 0 y 100.']
    else pesos[k] = v
  }
  if (!Object.keys(erroresPesos).length && Object.values(pesos).reduce((s, v) => s + v, 0) !== 100) erroresPesos.non_field_errors = ['Los cuatro pesos deben sumar 100.']
  const errores = Object.keys(erroresPesos).length ? { pesos: erroresPesos } : {}
  const umbral = cuerpo?.umbral
  if (!Number.isInteger(umbral) || umbral < 1 || umbral > 100) errores.umbral = ['Asegúrese de que este valor es menor o igual a 100.']
  return Object.keys(errores).length ? { errores } : { valores: { pesos: aInterno(pesos), umbral } }
}

// veces_mora (API) ↔ veces_en_mora (base simulada).
const aInterno = ({ veces_mora, ...resto }) => ({ veces_en_mora: veces_mora, ...resto })
const aApi = ({ veces_en_mora, ...resto }) => ({ veces_mora: veces_en_mora, ...resto })
const parametrosApi = () => ({ ...db.parametrosScore, pesos: aApi(db.parametrosScore.pesos) })

// Deudor del score como lo devuelve el backend (sin obligaciones ni mora).
const deudorApi = (d) => ({
  nombre_deudor: d.nombre_titular,
  numero_identificacion: d.identificacion,
  score: d.score,
  nivel: d.nivel,
  variables: {
    veces_en_mora: d.variables.veces_en_mora,
    monto_promedio_adeudado: d.variables.monto_promedio,
    tendencia_cuotas: d.variables.tendencia,
    pagos_parciales: d.variables.pagos_parciales,
  },
})

export const altoRiesgo = (parametros) => deudores(parametros).filter((d) => d.nivel === 'ALTO').length

export const scoreHandlers = [
  http.get(url(ENDPOINTS.score), async ({ request }) => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const nivel = (new URL(request.url).searchParams.get('nivel') ?? '').trim()
    if (nivel && !NIVELES.includes(nivel)) return error(400, { nivel: ['Usa ALTO, MEDIO o BAJO.'] })
    const filtrados = deudores().filter((d) => !nivel || d.nivel === nivel)
    return HttpResponse.json({
      fecha_corte: corteActual(),
      nivel: nivel || null,
      umbral: db.parametrosScore.umbral,
      total: filtrados.length,
      resultados: filtrados.map(deudorApi),
    })
  }),

  http.get(url(ENDPOINTS.parametrosScore), async () => {
    await espera()
    const { respuesta } = exigirSesion()
    return respuesta ?? HttpResponse.json(parametrosApi())
  }),

  http.put(url(ENDPOINTS.parametrosScore), async ({ request }) => {
    await espera()
    const { respuesta, usuario } = exigirSesion(SOLO_ADMIN)
    if (respuesta) return respuesta
    const { valores, errores } = leerParametros(await leerCuerpo(request))
    if (errores) return error(400, errores)
    const detalle = `${VARIABLES.map(([k, texto]) => `${texto} ${aApi(valores.pesos)[k]} %`).join(', ')} · umbral ${valores.umbral}`
    const fecha = ahoraBogotaISO()
    db.parametrosScore = { ...valores, por_confirmar: false, actualizado_por: usuario.nombre, fecha_actualizacion: fecha }
    const id = Math.max(0, ...db.historialScore.map((h) => h.id ?? 0)) + 1
    db.historialScore = [{ id, fecha, usuario: usuario.nombre, pesos: valores.pesos, umbral: valores.umbral, detalle: detalle.charAt(0).toUpperCase() + detalle.slice(1) }, ...db.historialScore]
    persistir()
    return HttpResponse.json(parametrosApi())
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
    if (respuesta) return respuesta
    // Las entradas guardadas antes de la 0.12 no traen id, pesos ni umbral.
    const n = db.historialScore.length
    return HttpResponse.json(
      db.historialScore.map((h, i) => ({ ...h, id: h.id ?? n - i, pesos: aApi(h.pesos ?? db.parametrosScore.pesos), umbral: h.umbral ?? db.parametrosScore.umbral })),
    )
  }),
]
