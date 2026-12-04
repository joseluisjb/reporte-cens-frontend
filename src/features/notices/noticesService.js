// Aviso Previo al Deudor (pantalla 19, RF36, RF37): obligaciones en mora de un corte con la situación de su
// aviso, envío o registro de un aviso y envío en lote por correo. Contrato 0.12 = lo que responde el backend
// (`ciclo/cumplimiento.py`): la lista es de un corte con actualización de estados (`fecha_corte` obligatoria)
// y no trae resumen, plazo ni último aviso; el resumen se calcula aquí. Solo Analista de Cartera.
import { api, ENDPOINTS } from '../../lib/api'
import { soloFecha } from '../../lib/format'
import { mapAviso } from '../compliance/complianceMapper'

// Valor por defecto del parámetro PLAZO_AVISO_PREVIO del backend (guía C-39). El backend todavía no lo expone.
export const PLAZO_AVISO_DIAS = 20

// 'AAAA-MM-DD' menos `dias` días calendario (a mediodía, para no correr la fecha por la zona horaria).
const restarDias = (iso, dias) => {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() - dias)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const mapObligacionAviso = (raw) => ({
  obligacionId: raw.obligacion_id ?? null,
  numeroObligacion: raw.numero_obligacion,
  nombreTitular: raw.nombre_titular,
  estadoTu: raw.estado_tu,
  valorMora: raw.valor_mora,
  ingresaEnCorte: raw.ingresa_en_corte,
  situacion: raw.situacion_aviso,
  puedeReportarDesde: soloFecha(raw.puede_reportar_desde),
  retencion: raw.retencion ?? null,
})

// Fechas de los cortes con actualización de estados, de la más reciente a la más antigua.
async function cortesConCiclo() {
  const { data } = await api.get(ENDPOINTS.ciclos)
  return [...new Set(data.map((c) => soloFecha(c.fecha_corte)))].sort().reverse()
}

// Situación del aviso de cada obligación en mora para `fechaCorte` (por defecto, el corte más reciente).
export async function getNotices(fechaCorte) {
  const cortes = await cortesConCiclo()
  const elegido = fechaCorte ?? cortes[0] ?? null
  const obligaciones = elegido ? (await api.get(ENDPOINTS.avisosPrevios, { params: { fecha_corte: elegido } })).data.map(mapObligacionAviso) : []
  const contar = (s) => obligaciones.filter((o) => o.situacion === s).length
  return {
    fechaCorte: elegido,
    proximoCorte: cortes[0] ?? null,
    ultimoCorte: cortes[1] ?? null,
    fechaLimite: elegido ? restarDias(elegido, PLAZO_AVISO_DIAS) : null,
    plazoDias: PLAZO_AVISO_DIAS,
    resumen: {
      enMora: obligaciones.length,
      aTiempo: contar('A_TIEMPO'),
      fueraDePlazo: contar('FUERA_DE_PLAZO'),
      pendientes: contar('SIN_AVISO') + contar('REBOTADO'),
      sinAviso: contar('SIN_AVISO'),
    },
    obligaciones,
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
