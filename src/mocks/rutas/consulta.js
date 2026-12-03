// Consulta de Obligación (pantalla 16, RF32, RF36, RF37) del backend simulado. Propuesta del contrato 0.11;
// SOLO Analista. El detalle y la línea de tiempo ya existen (rutas/obligaciones.js); aquí van los archivos
// en que se incluyó la obligación y su situación de aviso previo y revisión jurídica.
import { http, HttpResponse } from 'msw'
import { esEstadoDeCierre } from '../../features/transunion/catalogosTU'
import { ENDPOINTS } from '../../lib/api/endpoints'
import { alertaJuridica, situacionAviso } from '../datos/iteracion3'
import { aDetalle } from '../datos/obligacionesIteracion2'
import { db } from '../db'
import { error, espera, exigirSesion, idDeRuta, SOLO_ANALISTA, url } from '../utilidades'
import { aAviso, avisosDe, corteActual, plazoAviso, retencionDe } from './cumplimiento'

const NO_ENCONTRADA = { detail: 'Obligación no encontrada.' }
const buscar = (id) => db.obligaciones.find((o) => o.id === idDeRuta(id)) ?? null

// Archivos del corte de ingreso en adelante, hasta el corte en que cerró (si cerró).
function reportesDe(o) {
  const hasta = o.cierre?.fecha_corte ?? null
  return db.archivos
    .filter((a) => a.fecha_corte >= o.ingreso && (!hasta || a.fecha_corte <= hasta))
    .sort((a, b) => Date.parse(b.fecha_generacion) - Date.parse(a.fecha_generacion))
    .map((a) => ({ archivo_id: a.id, fecha_corte: a.fecha_corte, nombre: a.nombre, fecha_generacion: a.fecha_generacion, apto_envio: a.apto_envio, enviado: a.enviado, estado_corte: a.estado_corte }))
}

function cumplimientoDe(o) {
  const corte = corteActual()
  const d = aDetalle(o, corte)
  const enMora = d.valor_mora > 0 && !o.eliminada && !esEstadoDeCierre(o.estado)
  const aviso = enMora ? situacionAviso(avisosDe(o.numero), corte, plazoAviso()) : null
  return {
    fecha_corte: corte,
    en_mora: enMora,
    situacion_aviso: aviso?.situacion ?? null,
    puede_reportar_desde: aviso?.puedeReportarDesde ?? null,
    alerta_juridica: alertaJuridica({ fechaExigibilidad: d.fecha_exigibilidad, reportadaEnNegativo: !o.primer_reporte, enMora }, corte),
    concepto_juridico: db.conceptosJuridicos[o.numero] ?? null,
    retencion: retencionDe(o, corte),
    avisos: avisosDe(o.numero)
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id)
      .map(aAviso),
  }
}

export const consultaHandlers = [
  http.get(url(ENDPOINTS.obligacionReportes(':id')), async ({ params }) => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const o = buscar(params.id)
    return o ? HttpResponse.json(reportesDe(o)) : error(404, NO_ENCONTRADA)
  }),

  http.get(url(ENDPOINTS.obligacionCumplimiento(':id')), async ({ params }) => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const o = buscar(params.id)
    return o ? HttpResponse.json(cumplimientoDe(o)) : error(404, NO_ENCONTRADA)
  }),
]
