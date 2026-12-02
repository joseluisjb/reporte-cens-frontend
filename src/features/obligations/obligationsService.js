// Obligaciones de la Iteración 2 (pantalla 9, RF10–RF19, RF45–RF50) y su consulta avanzada y exportación
// (Iteración 3, RF32, RF33, RF42; contrato 0.10, propuesta). SOLO Analista de Cartera: el
// Administrador recibe 403. Implementado en el backend (contrato 0.9.5); con VITE_USE_MOCKS=true responden los mocks.
// Los errores llegan como ApiError (`message` en español y `fieldErrors`; usa `mapObligacionesFieldErrors`).
import { api, ENDPOINTS } from '../../lib/api'
import { hayValor, mapPagina } from '../../lib/api/pagina'
import { guardarArchivo, nombreDeDescarga } from '../../lib/descarga'
import { mapEventoObligacion, mapObligacionDetalle, mapObligacionResumen, mapResumenCartera } from './obligationsMapper'

export const LIMITE_OBLIGACIONES = 20

// Parámetros de la consulta que comparten la lista y la exportación. Los filtros vacíos no se envían.
//   estado: código de la Tabla 4b · eliminadas: true = solo las eliminadas en TransUnion (RF50)
//   cuotasMoraMin: al menos esas cuotas en mora · q: número de obligación o nombre del titular
//   abierta: true = solo las no cerradas ni eliminadas (contrato 0.9.3, formulario de refinanciación)
//   Consulta avanzada (contrato 0.10, RF32, RF42): mesDesde y mesHasta ('AAAA-MM', mes del corte),
//   numero (contiene), identificacion (NIT o cédula; el servidor la compara completa y responde enmascarada),
//   semaforo ('VERDE' | 'AMARILLO' | 'ROJO'), scoreMin y scoreMax (0 a 100).
function parametrosConsulta({ estado, eliminadas = false, abierta = false, cuotasMoraMin, q, mesDesde, mesHasta, numero, identificacion, semaforo, scoreMin, scoreMax } = {}) {
  const params = {}
  const texto = (v) => String(v).trim()
  if (hayValor(estado)) params.estado_tu = estado
  if (eliminadas) params.eliminada = 'true'
  if (abierta) params.abierta = 'true'
  if (hayValor(cuotasMoraMin)) params.cuotas_mora_min = cuotasMoraMin
  if (hayValor(q)) params.q = texto(q)
  if (hayValor(mesDesde)) params.desde = mesDesde
  if (hayValor(mesHasta)) params.hasta = mesHasta
  if (hayValor(numero)) params.numero_obligacion = texto(numero)
  if (hayValor(identificacion)) params.identificacion = texto(identificacion)
  if (hayValor(semaforo)) params.semaforo = semaforo
  if (hayValor(scoreMin)) params.score_min = scoreMin
  if (hayValor(scoreMax)) params.score_max = scoreMax
  return params
}

// Una página de obligaciones → { items, total }, ordenadas por número de obligación.
// `limite` de 1 a 100 (por defecto 20); `desplazamiento` desde 0.
export async function listObligations({ limite = LIMITE_OBLIGACIONES, desplazamiento = 0, ...filtros } = {}) {
  const params = { ...parametrosConsulta(filtros), limite, desplazamiento }
  const { data } = await api.get(ENDPOINTS.obligaciones, { params })
  return mapPagina(data, mapObligacionResumen)
}

export const FORMATOS_EXPORTACION = ['xlsx', 'csv']

// Exporta a Excel o CSV las obligaciones con los MISMOS filtros de la lista, sin paginar (RF33, RF39;
// contrato 0.10, propuesta). Guarda el archivo con el nombre que manda el servidor y lo devuelve.
// 400 por campo (usa `mapObligacionesFieldErrors`) y 413 si la consulta trae demasiadas filas (`message`).
export async function exportObligations({ formato, corteId, ...filtros }) {
  const params = { ...parametrosConsulta(filtros), formato }
  if (hayValor(corteId)) params.corte_id = corteId
  const { data, headers } = await api.get(ENDPOINTS.obligacionesExportar, { params, responseType: 'blob', headers: { Accept: '*/*' } })
  const nombre = nombreDeDescarga(headers?.['content-disposition']) ?? `obligaciones.${formato}`
  guardarArchivo(data, nombre)
  const filas = Number(headers?.['x-total-filas'])
  return { nombre, filas: Number.isFinite(filas) ? filas : null }
}

// Tarjetas de la cartera: por estado y por cuotas en mora (RF19), y financiaciones nuevas (RF10).
export async function getObligationsSummary() {
  const { data } = await api.get(ENDPOINTS.obligacionesResumen)
  return mapResumenCartera(data)
}

// Detalle de una obligación (404 → ApiError «Obligación no encontrada.»).
export async function getObligation(id) {
  const { data } = await api.get(ENDPOINTS.obligacion(id))
  return mapObligacionDetalle(data)
}

// Línea de tiempo de estados, del evento más reciente al más antiguo.
export async function getObligationTimeline(id) {
  const { data } = await api.get(ENDPOINTS.obligacionLineaTiempo(id))
  return data.map(mapEventoObligacion)
}
