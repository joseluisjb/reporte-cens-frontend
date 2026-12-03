// Consulta de Obligación (pantalla 16, RF32): estado e histórico de una obligación en pantalla, sin generar el
// archivo completo. Reusa el detalle, la línea de tiempo y la búsqueda de obligaciones (obligationsService) y
// suma los archivos en que se incluyó y su cumplimiento (aviso previo y revisión jurídica). Contrato 0.11,
// PROPUESTO; con VITE_USE_MOCKS=true responden los mocks. Solo Analista de Cartera.
import { api, ENDPOINTS } from '../../lib/api'
import { soloFecha } from '../../lib/format'
import { mapCumplimiento } from '../compliance/complianceMapper'

export { getObligation, getObligationTimeline, listObligations } from '../obligations/obligationsService'

// Archivos para TransUnion en que se incluyó, del más reciente al más antiguo.
export async function getObligationReports(id) {
  const { data } = await api.get(ENDPOINTS.obligacionReportes(id))
  return data.map((r) => ({
    archivoId: r.archivo_id,
    fechaCorte: soloFecha(r.fecha_corte),
    nombre: r.nombre,
    fechaGeneracion: new Date(r.fecha_generacion),
    aptoEnvio: r.apto_envio,
    enviado: r.enviado,
    estadoCorte: r.estado_corte,
  }))
}

// Aviso previo, avisos enviados, alerta jurídica y retención en el último corte.
export async function getObligationCompliance(id) {
  const { data } = await api.get(ENDPOINTS.obligacionCumplimiento(id))
  return mapCumplimiento(data)
}
