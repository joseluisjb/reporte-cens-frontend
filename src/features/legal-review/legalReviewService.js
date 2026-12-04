// Revisión Jurídica (pantalla 23; RF56 propuesto en la guía, C-41): obligaciones cuyo primer reporte negativo
// sería más de 18 meses después de la exigibilidad, o con más de 8 años sin pago, y el concepto de jurídica.
// Contrato 0.12 = lo que responde el backend (`ciclo/cumplimiento.py`): una lista con las del último corte con
// actualización de estados; el resumen se calcula aquí. Solo Analista de Cartera.
import { api, ENDPOINTS } from '../../lib/api'
import { soloFecha } from '../../lib/format'
import { mapConcepto } from '../compliance/complianceMapper'

const mapCaso = (raw) => ({
  numeroObligacion: raw.numero_obligacion,
  nombreTitular: raw.nombre_titular,
  estadoTu: null,
  alerta: raw.alerta_juridica,
  fechaExigibilidad: soloFecha(raw.fecha_exigibilidad),
  mesesDesdeExigibilidad: null,
  valorMora: raw.valor_mora,
  retencion: raw.retencion ?? null,
  concepto: mapConcepto(raw.concepto_juridico),
})

export async function getLegalReview() {
  const { data } = await api.get(ENDPOINTS.revisionJuridica)
  const obligaciones = data.map(mapCaso)
  const decision = (d) => obligaciones.filter((c) => c.concepto?.decision === d).length
  return {
    fechaCorte: null,
    proximoCorte: null,
    resumen: { pendientes: obligaciones.filter((c) => !c.concepto).length, autorizadas: decision('REPORTAR'), noReportar: decision('NO_REPORTAR') },
    obligaciones,
    proximas: [],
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
