// Dashboard de Cartera (pantalla 20, RF38, RF39) del backend simulado, con la forma del contrato 0.12 (la del
// backend); SOLO Analista. Indicadores del último corte filtrables por rango de mora y evolución mensual por
// rango de fechas.
import { http, HttpResponse } from 'msw'
import { descripcionEstado, esEstadoDeCierre } from '../../features/transunion/catalogosTU'
import { ENDPOINTS } from '../../lib/api/endpoints'
import { HISTORIA_CARTERA } from '../datos/iteracion3'
import { aResumen } from '../datos/obligacionesIteracion2'
import { db } from '../db'
import { error, espera, exigirSesion, SOLO_ANALISTA, url } from '../utilidades'
import { corteActual } from './cumplimiento'

const RANGOS = { todas: null, al_dia: [0, 0], '1-29': [1, 29], '30-89': [30, 89], '90-179': [90, 179], '180-359': [180, 359], '360+': [360, Infinity] }
const ORDEN_ESTADOS = ['01', '03', '06', '02', '07']
const FECHA = /^\d{4}-\d{2}-\d{2}$/

// Tramos de la Tabla 9 (por código de edad de mora), los mismos del backend.
const TRAMOS = [
  ['AL_DIA', (f) => f.valor_mora === 0],
  ['00', (f) => f.valor_mora > 0 && f.edad_mora === '00'],
  ['01', (f) => f.edad_mora === '01'],
  ['02', (f) => f.edad_mora === '02'],
  ['03', (f) => f.edad_mora === '03'],
  ['04-05', (f) => ['04', '05'].includes(f.edad_mora)],
  ['06-11', (f) => f.edad_mora >= '06' && f.edad_mora <= '11'],
  ['12-13', (f) => ['12', '13'].includes(f.edad_mora)],
  ['14', (f) => f.edad_mora === '14'],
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
    // OBS-E-16: por identificación, como el backend (agrupa por nombre e identificación).
    const d = porTitular.get(f.numero_identificacion) ?? { nombre_deudor: f.nombre_titular, numero_identificacion: f.numero_identificacion, obligaciones: 0, saldo: 0, valor_mora: 0, dias_mora: 0 }
    d.obligaciones += 1
    d.saldo += f.valor_saldo
    d.valor_mora += f.valor_mora
    d.dias_mora = Math.max(d.dias_mora, f.dias_mora)
    porTitular.set(f.numero_identificacion, d)
  }
  const ranking = [...porTitular.values()].sort((a, b) => (orden === 'dias' ? b.dias_mora - a.dias_mora : b.valor_mora - a.valor_mora) || a.nombre_deudor.localeCompare(b.nombre_deudor)).slice(0, 8)

  return {
    fecha_corte: corte,
    cortes: cortes.map((fecha, i) => ({ corte_id: i + 1, fecha_corte: fecha })),
    desde: desdeReal,
    hasta: hastaReal,
    rango_mora: rango,
    orden,
    indicadores: { obligaciones: filas.length, saldo, valor_mora: mora, porcentaje_mora: saldo ? Math.round((mora / saldo) * 1000) / 10 : 0 },
    por_estado: ORDEN_ESTADOS.map((e) => {
      const delEstado = filas.filter((f) => f.estado_tu === e)
      return { estado: e, label: descripcionEstado(e), cantidad: delEstado.length, monto_total: delEstado.reduce((s, f) => s + f.valor_saldo, 0) }
    }).filter((e) => e.cantidad > 0),
    por_edad_mora: TRAMOS.map(([tramo, cumple]) => {
      const delTramo = filas.filter(cumple)
      return { tramo, cantidad: delTramo.length, valor_mora: delTramo.reduce((s, f) => s + f.valor_mora, 0) }
    }),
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
