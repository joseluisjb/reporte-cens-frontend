// Revisión Jurídica (pantalla 23; RF56 propuesto en la guía, C-41): obligaciones cuyo primer reporte negativo
// sería más de 18 meses después de la exigibilidad, o con más de 8 años sin pago, y el concepto de jurídica.
// Contrato 0.11, PROPUESTO; con VITE_USE_MOCKS=true responden los mocks. Solo Analista de Cartera.
import { api, ENDPOINTS } from '../../lib/api'
import { soloFecha } from '../../lib/format'
import { mapConcepto } from '../compliance/complianceMapper'

const mapCaso = (raw) => ({
  obligacionId: raw.obligacion_id ?? null,
  numeroObligacion: raw.numero_obligacion,
  nombreTitular: raw.nombre_titular,
  estadoTu: raw.estado_tu ?? null,
  alerta: raw.alerta,
  fechaExigibilidad: soloFecha(raw.fecha_exigibilidad),
  mesesDesdeExigibilidad: raw.meses_desde_exigibilidad,
  valorMora: raw.valor_mora,
  reportadaEnNegativo: raw.reportada_en_negativo,
  concepto: mapConcepto(raw.concepto),
})

export async function getLegalReview() {
  const { data } = await api.get(ENDPOINTS.revisionJuridica)
  return {
    fechaCorte: soloFecha(data.fecha_corte),
    proximoCorte: soloFecha(data.proximo_corte),
    resumen: { pendientes: data.resumen.pendientes, autorizadas: data.resumen.autorizadas, noReportar: data.resumen.no_reportar },
    obligaciones: data.obligaciones.map(mapCaso),
    proximas: data.proximas.map(mapCaso),
  }
}

// Registra o cambia el concepto: { decision: 'REPORTAR' | 'NO_REPORTAR', referencia, fecha, observacion }.
export async function saveLegalConcept(numeroObligacion, { decision, referencia, fecha, observacion }) {
  const { data } = await api.put(ENDPOINTS.revisionJuridicaConcepto(numeroObligacion), { decision, referencia: referencia.trim(), fecha, observacion: observacion.trim() })
  return mapCaso(data)
}

// Valores del formulario → { campo: 'mensaje' }.
export function validarConcepto(v) {
  const errores = {}
  if (!v.decision) errores.decision = 'Selecciona la decisión de jurídica.'
  if (!v.referencia.trim()) errores.referencia = 'Ingresa la referencia del concepto de jurídica.'
  else if (v.referencia.trim().length > 80) errores.referencia = 'La referencia admite hasta 80 caracteres.'
  if (!v.fecha) errores.fecha = 'Selecciona la fecha del concepto.'
  if (v.observacion.trim().length > 200) errores.observacion = 'La observación admite hasta 200 caracteres.'
  return errores
}

// 30 → '2 años y 6 meses'; 20 → '20 meses'.
export const tiempoDesde = (meses) => (meses >= 24 ? `${Math.floor(meses / 12)} años y ${meses % 12} ${meses % 12 === 1 ? 'mes' : 'meses'}` : `${meses} ${meses === 1 ? 'mes' : 'meses'}`)
