// Traduce los datos de cumplimiento (contrato 0.11) al formato de la interfaz. Las fechas 'AAAA-MM-DD' se dejan
// como texto (con `new Date()` se correrían un día en Colombia).
//   AvisoPrevio      → { id, obligacionId, numeroObligacion, fecha, medio, contacto, estado, enviadoPor }
//   ConceptoJuridico → { decision, referencia, fecha, observacion, registradoPor }
import { soloFecha } from '../../lib/format'

export const mapAviso = (raw) => ({
  id: raw.id,
  obligacionId: raw.obligacion_id ?? null,
  numeroObligacion: raw.numero_obligacion,
  fecha: soloFecha(raw.fecha),
  medio: raw.medio,
  contacto: raw.contacto,
  estado: raw.estado,
  enviadoPor: raw.enviado_por ?? null,
})

export const mapConcepto = (raw) =>
  raw ? { decision: raw.decision, referencia: raw.referencia, fecha: soloFecha(raw.fecha), observacion: raw.observacion ?? '', registradoPor: raw.registrado_por ?? null } : null

// CumplimientoObligacion → { fechaCorte, enMora, situacionAviso, puedeReportarDesde, alertaJuridica, conceptoJuridico, retencion, avisos }
export const mapCumplimiento = (raw) => ({
  fechaCorte: soloFecha(raw.fecha_corte),
  enMora: raw.en_mora,
  situacionAviso: raw.situacion_aviso ?? null,
  puedeReportarDesde: soloFecha(raw.puede_reportar_desde),
  alertaJuridica: raw.alerta_juridica ?? null,
  conceptoJuridico: mapConcepto(raw.concepto_juridico),
  retencion: raw.retencion ?? null,
  avisos: raw.avisos.map(mapAviso),
})
