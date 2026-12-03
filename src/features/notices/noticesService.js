// Aviso Previo al Deudor (pantalla 19, RF36, RF37): obligaciones en mora de un corte con la situación de su
// aviso, envío o registro de un aviso y envío en lote por correo. Contrato 0.11, PROPUESTO: el backend todavía
// no tiene estas rutas; con VITE_USE_MOCKS=true responden los mocks. Solo Analista de Cartera.
import { api, ENDPOINTS } from '../../lib/api'
import { soloFecha } from '../../lib/format'
import { mapAviso } from '../compliance/complianceMapper'

const mapObligacionAviso = (raw) => ({
  obligacionId: raw.obligacion_id ?? null,
  numeroObligacion: raw.numero_obligacion,
  nombreTitular: raw.nombre_titular,
  valorMora: raw.valor_mora,
  diasMora: raw.dias_mora,
  cuotasMora: raw.cuotas_mora,
  ingresaEnCorte: raw.ingresa_en_corte,
  situacion: raw.situacion,
  puedeReportarDesde: soloFecha(raw.puede_reportar_desde),
  ultimoAviso: raw.ultimo_aviso ? mapAviso(raw.ultimo_aviso) : null,
})

// Situación del aviso de cada obligación en mora para `fechaCorte` (por defecto, el próximo corte).
export async function getNotices(fechaCorte) {
  const { data } = await api.get(ENDPOINTS.avisosPrevios, { params: fechaCorte ? { fecha_corte: fechaCorte } : undefined })
  const r = data.resumen
  return {
    fechaCorte: soloFecha(data.fecha_corte),
    proximoCorte: soloFecha(data.proximo_corte),
    ultimoCorte: soloFecha(data.ultimo_corte),
    fechaLimite: soloFecha(data.fecha_limite),
    plazoDias: data.plazo_dias,
    resumen: { enMora: r.en_mora, aTiempo: r.a_tiempo, fueraDePlazo: r.fuera_de_plazo, pendientes: r.pendientes, sinAviso: r.sin_aviso },
    obligaciones: data.obligaciones.map(mapObligacionAviso),
  }
}

// Envía un aviso por correo o SMS, o registra la entrega de una carta (`fechaEntrega` 'AAAA-MM-DD').
// 400 por campo (usa `mapNoticeFieldErrors`), 422 sin ese medio de contacto, 502 si falla el envío.
export async function sendNotice({ numeroObligacion, medio, fechaEntrega }) {
  const cuerpo = { numero_obligacion: numeroObligacion, medio }
  if (medio === 'CARTA') cuerpo.fecha_entrega = fechaEntrega
  const { data } = await api.post(ENDPOINTS.avisosPrevios, cuerpo)
  return mapAviso(data)
}

// Envía por correo los avisos de todas las obligaciones sin aviso del corte → { enviados, numeros }.
export async function sendPendingNotices(fechaCorte) {
  const { data } = await api.post(ENDPOINTS.avisosPreviosMasivo, { fecha_corte: fechaCorte })
  return { enviados: data.enviados, numeros: data.numeros_obligacion }
}

export const mapNoticeFieldErrors = (fe = {}) => ({ medio: fe.medio, fechaEntrega: fe.fecha_entrega, general: fe.numero_obligacion })
