// Reportes Complementarios (pantalla 17, RF33): reportes de consulta en Excel o PDF, adicionales al archivo
// para TransUnion. Contrato 0.11, PROPUESTO: el backend todavía no tiene estas rutas; con VITE_USE_MOCKS=true
// responden los mocks. Solo Analista de Cartera.
import { api, ENDPOINTS } from '../../lib/api'
import { guardarArchivo, nombreDeDescarga } from '../../lib/descarga'
import { soloFecha } from '../../lib/format'

export const FORMATOS_REPORTE = Object.freeze([
  { valor: 'XLSX', etiqueta: 'Excel' },
  { valor: 'PDF', etiqueta: 'PDF' },
])
export const etiquetaFormato = (valor) => FORMATOS_REPORTE.find((f) => f.valor === valor)?.etiqueta ?? valor

const mapReporte = (raw) => ({
  id: raw.id,
  tipo: raw.tipo,
  nombre: raw.nombre,
  corteId: raw.corte_id ?? null,
  fechaCorte: soloFecha(raw.fecha_corte),
  obligacionId: raw.obligacion_id ?? null,
  formato: raw.formato,
  filas: raw.filas,
  generadoPor: raw.generado_por ?? null,
  fechaGeneracion: new Date(raw.fecha_generacion),
})

// Tipos de reporte con sus filas para un corte (por defecto, el último) y los cortes que se pueden elegir.
export async function getReportTypes(corteId) {
  const { data } = await api.get(ENDPOINTS.reportesComplementariosTipos, { params: corteId ? { corte_id: corteId } : undefined })
  return {
    corteId: data.corte_id,
    fechaCorte: soloFecha(data.fecha_corte),
    cortes: data.cortes.map((c) => ({ corteId: c.corte_id, fechaCorte: soloFecha(c.fecha_corte) })),
    tipos: data.tipos.map((t) => ({ tipo: t.tipo, nombre: t.nombre, descripcion: t.descripcion, filas: t.filas })),
  }
}

// Reportes ya generados, del más reciente al más antiguo.
export async function listReports() {
  const { data } = await api.get(ENDPOINTS.reportesComplementarios)
  return data.map(mapReporte)
}

// Descarga un reporte ya generado; devuelve el nombre con que se guardó.
export async function downloadReport(reporte) {
  const { data, headers } = await api.get(ENDPOINTS.reporteComplementarioDescarga(reporte.id), { responseType: 'blob', headers: { Accept: '*/*' } })
  const nombre = nombreDeDescarga(headers?.['content-disposition']) ?? `${reporte.nombre}.${reporte.formato === 'PDF' ? 'pdf' : 'xlsx'}`
  guardarArchivo(data, nombre)
  return nombre
}

// Genera el reporte y lo descarga. `tipo` del contrato (RESUMEN_CARTERA…, HISTORICO_OBLIGACION con
// `obligacionId`); `formato` 'XLSX' o 'PDF'. Devuelve { reporte, nombre }.
export async function generateReport({ tipo, formato, corteId, obligacionId }) {
  const cuerpo = { tipo, formato }
  if (corteId) cuerpo.corte_id = corteId
  if (obligacionId) cuerpo.obligacion_id = obligacionId
  const { data } = await api.post(ENDPOINTS.reportesComplementarios, cuerpo)
  const reporte = mapReporte(data)
  const nombre = await downloadReport(reporte)
  return { reporte, nombre }
}
