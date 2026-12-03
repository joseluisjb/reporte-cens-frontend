// Dashboard de Cartera (pantalla 20, RF38, RF39) del backend simulado. Propuesta del contrato 0.11; SOLO
// Analista. Indicadores del último corte filtrables por rango de mora y evolución mensual por rango de fechas.
import { http, HttpResponse } from 'msw'
import { esEstadoDeCierre } from '../../features/transunion/catalogosTU'
import { ENDPOINTS } from '../../lib/api/endpoints'
import { HISTORIA_CARTERA } from '../datos/iteracion3'
import { aResumen } from '../datos/obligacionesIteracion2'
import { db } from '../db'
import { error, espera, exigirSesion, SOLO_ANALISTA, url } from '../utilidades'
import { corteActual } from './cumplimiento'

const RANGOS = { todas: null, al_dia: [0, 0], '1-29': [1, 29], '30-89': [30, 89], '90-179': [90, 179], '180-359': [180, 359], '360+': [360, Infinity] }
const ORDEN_ESTADOS = ['01', '03', '06', '02', '07']
const FECHA = /^\d{4}-\d{2}-\d{2}$/

// Tramos de la Tabla 9 del mockup (por código de edad de mora).
const TRAMOS = [
  ['AL_DIA', 'Al día', (f) => f.valor_mora === 0],
  ['00', '00 · con mora (menos de 30 días)', (f) => f.valor_mora > 0 && f.edad_mora === '00'],
  ['01', '01 · Mora 30', (f) => f.edad_mora === '01'],
  ['02', '02 · Mora 60', (f) => f.edad_mora === '02'],
  ['03', '03 · Mora 90', (f) => f.edad_mora === '03'],
  ['04-05', '04 a 05 · Mora 120 a 179', (f) => ['04', '05'].includes(f.edad_mora)],
  ['06-11', '06 a 11 · Mora 180 a 359', (f) => f.edad_mora >= '06' && f.edad_mora <= '11'],
  ['12-13', '12 a 13 · Mora 360 a 729', (f) => ['12', '13'].includes(f.edad_mora)],
  ['14', '14 · Mora 730 o más', (f) => f.edad_mora === '14'],
]

// Las obligaciones que cuentan en un corte: no eliminadas, ya ingresadas y no cerradas antes de ese corte.
const vivasAl = (fecha) =>
  db.obligaciones.filter((o) => !o.eliminada && o.ingreso <= fecha && !(esEstadoDeCierre(o.estado) && o.cierre?.fecha_corte && o.cierre.fecha_corte < fecha)).map((o) => aResumen(o, fecha))

const cumpleRango = (f, rango) => {
  const limites = RANGOS[rango]
  if (!limites) return true
  if (limites[1] === 0) return f.valor_mora === 0
  return f.valor_mora > 0 && f.dias_mora >= limites[0] && f.dias_mora <= limites[1]
}

// Evolución: la historia del mockup y, desde el 30/09, una foto calculada por cada corte con ciclo.
function evolucion() {
  const ciclos = [...new Set(db.ciclos.map((c) => c.fecha_corte))].filter((f) => f >= '2026-09-30').sort()
  const fotos = ciclos.map((fecha) => {
    const filas = vivasAl(fecha)
    return { fecha_corte: fecha, valor_mora: filas.reduce((s, f) => s + f.valor_mora, 0), saldo: filas.reduce((s, f) => s + f.valor_saldo, 0), obligaciones: filas.length }
  })
  return [...HISTORIA_CARTERA.filter((h) => !ciclos.includes(h.fecha_corte)), ...fotos].sort((a, b) => a.fecha_corte.localeCompare(b.fecha_corte))
}

export function dashboard({ desde, hasta, rango = 'todas', orden = 'monto' }) {
  const corte = corteActual()
  const serie = evolucion()
  const cortes = serie.map((s) => s.fecha_corte)
  const hastaReal = hasta && cortes.includes(hasta) ? hasta : cortes.at(-1)
  let desdeReal = desde && cortes.includes(desde) ? desde : cortes[0]
  if (desdeReal > hastaReal) desdeReal = hastaReal

  const filas = vivasAl(corte).filter((f) => cumpleRango(f, rango))
  const saldo = filas.reduce((s, f) => s + f.valor_saldo, 0)
  const mora = filas.reduce((s, f) => s + f.valor_mora, 0)
  const porTitular = new Map()
  for (const f of filas.filter((x) => x.valor_mora > 0 && !x.cerrada)) {
    const d = porTitular.get(f.nombre_titular) ?? { nombre_titular: f.nombre_titular, obligaciones: 0, valor_mora: 0, dias_mora: 0 }
    d.obligaciones += 1
    d.valor_mora += f.valor_mora
    d.dias_mora = Math.max(d.dias_mora, f.dias_mora)
    porTitular.set(f.nombre_titular, d)
  }
  const ranking = [...porTitular.values()].sort((a, b) => (orden === 'dias' ? b.dias_mora - a.dias_mora : b.valor_mora - a.valor_mora) || a.nombre_titular.localeCompare(b.nombre_titular)).slice(0, 8)

  return {
    fecha_corte: corte,
    cortes,
    desde: desdeReal,
    hasta: hastaReal,
    rango_mora: rango,
    orden,
    indicadores: { obligaciones: filas.length, saldo, valor_mora: mora, porcentaje_mora: saldo ? Math.round((mora / saldo) * 1000) / 10 : 0 },
    por_estado: ORDEN_ESTADOS.map((e) => ({ estado_tu: e, cantidad: filas.filter((f) => f.estado_tu === e).length })),
    por_edad_mora: TRAMOS.map(([tramo, etiqueta, cumple]) => ({ tramo, etiqueta, cantidad: filas.filter(cumple).length })),
    evolucion: serie.filter((s) => s.fecha_corte >= desdeReal && s.fecha_corte <= hastaReal),
    ranking,
  }
}

export const dashboardHandlers = [
  http.get(url(ENDPOINTS.dashboard), async ({ request }) => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const params = new URL(request.url).searchParams
    const valor = (n) => (params.get(n) ?? '').trim()
    const errores = {}
    for (const campo of ['desde', 'hasta']) if (valor(campo) && !FECHA.test(valor(campo))) errores[campo] = ['Escribe la fecha como AAAA-MM-DD.']
    if (valor('rango_mora') && !Object.hasOwn(RANGOS, valor('rango_mora'))) errores.rango_mora = ['Rango de mora no válido.']
    if (valor('orden') && !['monto', 'dias'].includes(valor('orden'))) errores.orden = ['Ordena por monto o por días.']
    if (Object.keys(errores).length) return error(400, errores)
    return HttpResponse.json(dashboard({ desde: valor('desde'), hasta: valor('hasta'), rango: valor('rango_mora') || 'todas', orden: valor('orden') || 'monto' }))
  }),
]
