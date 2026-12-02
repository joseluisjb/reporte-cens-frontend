// Rutas de obligaciones de la Iteración 2 (pantalla 9, RF10–RF19, RF45–RF50) y de la consulta avanzada y la
// exportación de la Iteración 3 (RF32, RF33, RF42, contrato 0.10) del backend simulado. SOLO Analista de Cartera (el
// Administrador recibe 403). Datos: las 12 obligaciones del mockup v3 (mocks/datos/obligacionesIteracion2.js).
import { http, HttpResponse } from 'msw'
import { descripcionEstado, ESTADOS_OBLIGACION } from '../../features/transunion/catalogosTU'
import { ENDPOINTS } from '../../lib/api/endpoints'
import { aDetalle, aResumen, identificacionCompleta, lineaTiempo, mesDeReporte, resumenCartera } from '../datos/obligacionesIteracion2'
import { db } from '../db'
import { corteVigente } from './ciclos'
import { PESOS_POR_DEFECTO } from '../score'
import { aEntero, error, espera, exigirSesion, hoyLocalISO, idDeRuta, SOLO_ANALISTA, url } from '../utilidades'
import { libroXlsx } from '../xlsxMinimo'
import { leerPaginacion } from './extracciones'

const MSG = {
  estado: 'Estado no válido.',
  eliminada: 'Usa true o false.',
  cuotas: 'Indica un número entero de cuotas, 0 o más.',
  q: 'La búsqueda admite hasta 60 caracteres.',
  mes: 'Escribe el mes como AAAA-MM, por ejemplo 2026-01.',
  rangoMeses: 'El mes final no puede ser anterior al inicial.',
  numero: 'El número de obligación admite hasta 20 caracteres.',
  identificacion: 'Escribe solo números, letras o guiones, hasta 20 caracteres.',
  semaforo: 'Usa VERDE, AMARILLO o ROJO.',
  score: 'Indica un score entre 0 y 100.',
  rangoScore: 'El score máximo no puede ser menor que el mínimo.',
  formato: 'Elige xlsx o csv.',
}
const NO_ENCONTRADA = { detail: 'Obligación no encontrada.' }
const MES = /^\d{4}-(0[1-9]|1[0-2])$/
const SEMAFOROS = ['VERDE', 'AMARILLO', 'ROJO']

// Filtros de la consulta (comunes a `GET /obligaciones/` y a la exportación) → { filtros } o { errores }.
function leerFiltrosConsulta(params) {
  const valor = (nombre) => (params.get(nombre) ?? '').trim()
  const errores = {}
  const filtros = { eliminada: false, abierta: false }

  const estado = valor('estado_tu')
  if (estado) {
    if (Object.hasOwn(ESTADOS_OBLIGACION, estado)) filtros.estado_tu = estado
    else errores.estado_tu = [MSG.estado]
  }
  for (const nombre of ['eliminada', 'abierta']) {
    const texto = valor(nombre)
    if (!texto) continue
    if (texto === 'true' || texto === 'false') filtros[nombre] = texto === 'true'
    else errores[nombre] = [MSG.eliminada]
  }
  const cuotas = valor('cuotas_mora_min')
  if (cuotas) {
    const n = aEntero(cuotas)
    if (n === null || n < 0) errores.cuotas_mora_min = [MSG.cuotas]
    else filtros.cuotas_mora_min = n
  }
  const q = valor('q')
  if (q.length > 60) errores.q = [MSG.q]
  else if (q) filtros.q = q.toLowerCase()

  // Contrato 0.10 (RF32, RF42): consulta avanzada.
  for (const nombre of ['desde', 'hasta']) {
    const texto = valor(nombre)
    if (!texto) continue
    if (MES.test(texto)) filtros[nombre] = texto
    else errores[nombre] = [MSG.mes]
  }
  if (filtros.desde && filtros.hasta && filtros.hasta < filtros.desde) errores.hasta = [MSG.rangoMeses]
  const numero = valor('numero_obligacion')
  if (numero.length > 20) errores.numero_obligacion = [MSG.numero]
  else if (numero) filtros.numero_obligacion = numero.toLowerCase()
  const identificacion = valor('identificacion')
  if (identificacion && !/^[0-9A-Za-z-]{1,20}$/.test(identificacion)) errores.identificacion = [MSG.identificacion]
  else if (identificacion) filtros.identificacion = identificacion.replaceAll('-', '')
  const semaforo = valor('semaforo')
  if (semaforo) {
    if (SEMAFOROS.includes(semaforo)) filtros.semaforo = semaforo
    else errores.semaforo = [MSG.semaforo]
  }
  for (const nombre of ['score_min', 'score_max']) {
    const texto = valor(nombre)
    if (!texto) continue
    const n = /^\d+(\.\d+)?$/.test(texto) ? Number(texto) : null
    if (n === null || n > 100) errores[nombre] = [MSG.score]
    else filtros[nombre] = n
  }
  if (filtros.score_min !== undefined && filtros.score_max !== undefined && filtros.score_max < filtros.score_min) errores.score_max = [MSG.rangoScore]

  return Object.keys(errores).length ? { errores } : { filtros }
}

// Filtros y paginación de `GET /obligaciones/` → { filtros }, { errores } ({ campo: ['mensaje'] }, como DRF)
// o { detail } si la paginación no es válida (contrato 0.9.3: igual que la extracción).
// Un filtro vacío (`?q=`) se ignora, igual que si no viniera.
export function leerFiltrosObligaciones(params) {
  const { filtros, errores } = leerFiltrosConsulta(params)
  if (errores) return { errores }
  const paginacion = leerPaginacion(params)
  if (paginacion.error) return { detail: paginacion.error }
  return { filtros: { ...filtros, limite: paginacion.limite, desplazamiento: paginacion.desplazamiento } }
}

// `o`: la obligación guardada; `fila`: su ObligacionResumen al corte.
function cumple(o, fila, corte, f) {
  if (fila.eliminada !== f.eliminada) return false
  if (f.abierta && (fila.cerrada || fila.eliminada)) return false
  if (f.estado_tu && fila.estado_tu !== f.estado_tu) return false
  if (f.cuotas_mora_min !== undefined && fila.cuotas_mora < f.cuotas_mora_min) return false
  if (f.q && !fila.numero_obligacion.toLowerCase().includes(f.q) && !fila.nombre_titular.toLowerCase().includes(f.q)) return false
  const mes = mesDeReporte(o, corte)
  if (f.desde && mes < f.desde) return false
  if (f.hasta && mes > f.hasta) return false
  if (f.numero_obligacion && !fila.numero_obligacion.toLowerCase().includes(f.numero_obligacion)) return false
  if (f.identificacion && !identificacionCompleta(o).includes(f.identificacion)) return false
  if (f.semaforo && fila.semaforo !== f.semaforo) return false
  if (f.score_min !== undefined && (fila.score_riesgo === null || fila.score_riesgo < f.score_min)) return false
  if (f.score_max !== undefined && (fila.score_riesgo === null || fila.score_riesgo > f.score_max)) return false
  return true
}

// Opciones del cálculo de cada fila: pesos vigentes del score y la fecha de hoy (plazo de la notificación).
export const opcionesDeFila = () => ({ pesos: db.parametrosScore ?? PESOS_POR_DEFECTO, hoy: hoyLocalISO() })

// Obligaciones que cumplen los filtros, por número.
function consultar(filtros, corte = corteVigente()) {
  const opciones = opcionesDeFila()
  return db.obligaciones
    .map((o) => ({ o, fila: aResumen(o, corte, opciones) }))
    .filter(({ o, fila }) => cumple(o, fila, corte, filtros))
    .map(({ fila }) => fila)
    .sort((a, b) => a.numero_obligacion.localeCompare(b.numero_obligacion))
}

// ── Exportación (RF33) ──
const ENCABEZADOS = ['N° Obligación', 'Titular', 'NIT/CC', 'Estado TU', 'Edad mora', 'Saldo', 'Valor mora', 'Score', 'Semáforo']
const TEXTO_SEMAFORO = { VERDE: 'Riesgo bajo', AMARILLO: 'Riesgo medio', ROJO: 'Riesgo alto' }
const aFilaExportada = (f) => [
  f.numero_obligacion,
  f.nombre_titular,
  f.numero_identificacion,
  `${f.estado_tu} ${descripcionEstado(f.estado_tu)}`,
  f.edad_mora,
  f.valor_saldo,
  f.valor_mora,
  f.score_riesgo,
  f.semaforo ? TEXTO_SEMAFORO[f.semaforo] : '',
]
// CSV para Excel en español: separador `;`, coma decimal, UTF-8 con BOM y fin de línea CRLF (por confirmar, CP-E-09).
const celdaCsv = (v) => {
  if (v === null || v === undefined) return ''
  const texto = typeof v === 'number' ? String(v).replace('.', ',') : String(v)
  return /[;"\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto
}
const aCsv = (filas) => '\uFEFF' + filas.map((fila) => fila.map(celdaCsv).join(';')).join('\r\n') + '\r\n'
const TIPOS = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv; charset=utf-8' }

const buscar = (id) => db.obligaciones.find((o) => o.id === idDeRuta(id)) ?? null

export const obligacionesHandlers = [
  http.get(url(ENDPOINTS.obligaciones), async ({ request }) => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const { filtros, errores, detail } = leerFiltrosObligaciones(new URL(request.url).searchParams)
    if (errores) return error(400, errores)
    if (detail) return error(400, { detail })
    const filas = consultar(filtros)
    const { limite, desplazamiento } = filtros
    return HttpResponse.json({ total: filas.length, resultados: filas.slice(desplazamiento, desplazamiento + limite) })
  }),

  // RF33: antes que `/:id/`, o 'exportar' se tomaría por un id. Los mismos filtros, sin paginar.
  http.get(url(ENDPOINTS.obligacionesExportar), async ({ request }) => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const params = new URL(request.url).searchParams
    const formato = (params.get('formato') ?? '').trim()
    const { filtros, errores = {} } = leerFiltrosConsulta(params)
    if (!Object.hasOwn(TIPOS, formato)) errores.formato = [MSG.formato]
    if (Object.keys(errores).length) return error(400, errores)
    let corte = corteVigente()
    const corteId = (params.get('corte_id') ?? '').trim()
    if (corteId) {
      const delCorte = db.cortes.find((c) => c.id === idDeRuta(corteId) && c.estado !== 'ANULADO')
      if (!delCorte) return error(404, { detail: 'Corte no encontrado.' })
      corte = delCorte.fecha_corte
    }
    const filas = consultar(filtros, corte)
    const tabla = [ENCABEZADOS, ...filas.map(aFilaExportada)]
    const nombre = `obligaciones_${hoyLocalISO().replaceAll('-', '')}.${formato}`
    const cuerpo = formato === 'xlsx' ? libroXlsx(tabla) : aCsv(tabla)
    return new HttpResponse(cuerpo, {
      status: 200,
      headers: { 'Content-Type': TIPOS[formato], 'Content-Disposition': `attachment; filename="${nombre}"`, 'X-Total-Filas': String(filas.length) },
    })
  }),

  // Antes que `/:id/`, o 'resumen' se tomaría por un id.
  http.get(url(ENDPOINTS.obligacionesResumen), async () => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    return respuesta ?? HttpResponse.json(resumenCartera(db.obligaciones, corteVigente()))
  }),

  http.get(url(ENDPOINTS.obligacion(':id')), async ({ params }) => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const obligacion = buscar(params.id)
    return obligacion ? HttpResponse.json(aDetalle(obligacion, corteVigente(), opcionesDeFila())) : error(404, NO_ENCONTRADA)
  }),

  http.get(url(ENDPOINTS.obligacionLineaTiempo(':id')), async ({ params }) => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const obligacion = buscar(params.id)
    return obligacion ? HttpResponse.json(lineaTiempo(obligacion)) : error(404, NO_ENCONTRADA)
  }),
]
