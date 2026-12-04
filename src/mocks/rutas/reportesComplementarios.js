// Reportes Complementarios (pantalla 17, RF33) del backend simulado. Propuesta del contrato 0.11; SOLO
// Analista. Genera reportes de consulta en Excel (xlsxMinimo) o PDF (pdfMinimo), los registra y los entrega.
import { http, HttpResponse } from 'msw'
import { descripcionEdadMora, descripcionEstado, esEstadoDeCierre } from '../../features/transunion/catalogosTU'
import { ENDPOINTS } from '../../lib/api/endpoints'
import { formatearFechaISO } from '../../lib/format'
import { NOMBRE_HISTORICO, TIPOS_REPORTE } from '../datos/iteracion3'
import { aResumen, lineaTiempo } from '../datos/obligacionesIteracion2'
import { db, persistir } from '../db'
import { documentoPdf } from '../pdfMinimo'
import { ahoraBogotaISO, error, espera, exigirSesion, idDeRuta, leerCuerpo, SOLO_ANALISTA, url } from '../utilidades'
import { libroXlsx } from '../xlsxMinimo'
import { aAviso, casosJuridicos, deudores, retencionDe } from './cumplimiento'

const FORMATOS = ['XLSX', 'PDF']
const TIPOS = [...TIPOS_REPORTE.map((t) => t.tipo), 'HISTORICO_OBLIGACION']
const NIVEL = { ALTO: 'Alto', MEDIO: 'Medio', BAJO: 'Bajo' }
const ALERTA = { PRIMER_REPORTE_TARDIO: 'Primer reporte negativo tardío', DATO_CADUCADO: 'Dato negativo caducado' }

const cortesVisibles = () => db.cortes.filter((c) => c.estado !== 'ANULADO').sort((a, b) => b.fecha_corte.localeCompare(a.fecha_corte))
const buscarCorte = (id) => cortesVisibles().find((c) => c.id === id) ?? null
const vivas = (fecha) => db.obligaciones.filter((o) => !o.eliminada && o.ingreso <= fecha && !(o.cierre && o.cierre.fecha_corte < fecha))

// Filas de cada reporte para un corte: [encabezados, ...filas].
function tabla(tipo, corte, obligacion) {
  const fecha = corte?.fecha_corte
  switch (tipo) {
    case 'RESUMEN_CARTERA': {
      const filas = vivas(fecha).map((o) => aResumen(o, fecha))
      const estados = [...new Set(filas.map((f) => f.estado_tu))]
      return [
        ['Estado', 'Obligaciones', 'Saldo', 'Valor en mora'],
        ...estados.map((e) => {
          const del = filas.filter((f) => f.estado_tu === e)
          return [`${e} ${descripcionEstado(e)}`, del.length, del.reduce((s, f) => s + f.valor_saldo, 0), del.reduce((s, f) => s + f.valor_mora, 0)]
        }),
      ]
    }
    case 'INCONSISTENCIAS': {
      const archivos = db.archivos.filter((a) => a.fecha_corte === fecha)
      const deTransUnion = archivos.flatMap((a) => db.resultadosCargue[a.id]?.inconsistencias ?? []).map((i) => [i.numero_obligacion, 'Respuesta de TransUnion', `${i.codigo ?? ''} ${i.descripcion ?? ''}`.trim()])
      const retenidas = vivas(fecha)
        .map((o) => [o, retencionDe(o, fecha)])
        .filter(([, r]) => r)
        .map(([o, r]) => [o.numero, 'Retenida del archivo', r === 'AVISO_PREVIO' ? 'Sin aviso previo a tiempo' : 'Pendiente de revisión jurídica'])
      return [['N° Obligación', 'Origen', 'Detalle'], ...deTransUnion, ...retenidas]
    }
    case 'OBLIGACIONES_EN_MORA':
      return [
        ['N° Obligación', 'Titular', 'NIT/CC', 'Valor en mora', 'Días de mora', 'Edad de mora', 'Cuotas en mora'],
        ...vivas(fecha)
          .filter((o) => !esEstadoDeCierre(o.estado))
          .map((o) => aResumen(o, fecha))
          .filter((f) => f.valor_mora > 0)
          .map((f) => [f.numero_obligacion, f.nombre_titular, f.numero_identificacion, f.valor_mora, f.dias_mora, `${f.edad_mora} ${descripcionEdadMora(f.edad_mora)}`, f.cuotas_mora]),
      ]
    case 'DEUDORES_ALTO_RIESGO':
      return [
        ['Deudor', 'NIT/CC', 'Score', 'Nivel', 'Veces en mora', 'Monto promedio', 'Tendencia', 'Pagos parciales'],
        ...deudores()
          .filter((d) => d.nivel === 'ALTO')
          .map((d) => [d.nombre_titular, d.identificacion, d.score, NIVEL[d.nivel], d.variables.veces_en_mora, d.variables.monto_promedio, d.variables.tendencia, d.variables.pagos_parciales]),
      ]
    case 'AVISOS_PREVIOS':
      return [['N° Obligación', 'Fecha', 'Medio', 'Contacto', 'Estado'], ...db.avisosPrevios.map(aAviso).map((a) => [a.numero_obligacion, formatearFechaISO(a.fecha), a.medio, a.contacto, a.estado])]
    case 'REVISION_JURIDICA': {
      const { obligaciones, proximas } = casosJuridicos()
      return [
        ['N° Obligación', 'Titular', 'Alerta', 'Fecha de exigibilidad', 'Valor en mora', 'Concepto'],
        ...[...obligaciones, ...proximas].map((c) => [c.numero_obligacion, c.nombre_titular, ALERTA[c.alerta], formatearFechaISO(c.fecha_exigibilidad), c.valor_mora, c.concepto ? (c.concepto.decision === 'REPORTAR' ? 'Autorizado para reportar' : 'No reportar') : 'Pendiente']),
      ]
    }
    case 'HISTORICO_OBLIGACION':
      return [['Fecha', 'Estado', 'Edad de mora', 'Novedad'], ...lineaTiempo(obligacion).map((e) => [formatearFechaISO(e.fecha), `${e.estado_tu} ${descripcionEstado(e.estado_tu)}`, e.edad_mora, e.descripcion])]
    default:
      return [[]]
  }
}

function tiposDisponibles(corte) {
  return TIPOS_REPORTE.map((t) => ({ ...t, filas: tabla(t.tipo, corte).length - 1 }))
}

const nombreDeArchivo = (r) => {
  const base = r.tipo === 'HISTORICO_OBLIGACION' ? `historico_${(db.obligaciones.find((o) => o.id === r.obligacion_id)?.numero ?? r.obligacion_id)}` : r.tipo.toLowerCase()
  const fecha = (r.fecha_corte ?? r.fecha_generacion.slice(0, 10)).replaceAll('-', '')
  return `${base}_${fecha}.${r.formato === 'PDF' ? 'pdf' : 'xlsx'}`
}

function contenido(r) {
  const corte = r.corte_id ? buscarCorte(r.corte_id) : null
  const obligacion = r.obligacion_id ? db.obligaciones.find((o) => o.id === r.obligacion_id) : null
  const filas = tabla(r.tipo, corte, obligacion)
  if (r.formato === 'XLSX') return libroXlsx(filas, r.nombre.slice(0, 31))
  const titulo = `${r.nombre}${corte ? ` · corte ${formatearFechaISO(corte.fecha_corte)}` : ''}`
  return documentoPdf(titulo, filas.map((f) => f.join(' | ')))
}

export const reportesComplementariosHandlers = [
  http.get(url(ENDPOINTS.reportesComplementariosTipos), async ({ request }) => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const texto = new URL(request.url).searchParams.get('corte_id')
    const corte = texto ? buscarCorte(idDeRuta(texto)) : cortesVisibles()[0]
    if (!corte) return error(404, { detail: 'Corte no encontrado.' })
    return HttpResponse.json({
      corte_id: corte.id,
      fecha_corte: corte.fecha_corte,
      cortes: cortesVisibles().map((c) => ({ corte_id: c.id, fecha_corte: c.fecha_corte })),
      tipos: tiposDisponibles(corte),
    })
  }),

  http.get(url(ENDPOINTS.reportesComplementarios), async () => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    return HttpResponse.json([...db.reportesComplementarios].sort((a, b) => Date.parse(b.fecha_generacion) - Date.parse(a.fecha_generacion) || b.id - a.id))
  }),

  http.post(url(ENDPOINTS.reportesComplementarios), async ({ request }) => {
    await espera()
    const { respuesta, usuario } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const cuerpo = (await leerCuerpo(request)) ?? {}
    const errores = {}
    if (!TIPOS.includes(cuerpo.tipo)) errores.tipo = ['Elige un tipo de reporte.']
    if (!FORMATOS.includes(cuerpo.formato)) errores.formato = ['Elige Excel o PDF.']
    if (cuerpo.tipo === 'HISTORICO_OBLIGACION' && !Number.isInteger(cuerpo.obligacion_id)) errores.obligacion_id = ['Indica la obligación.']
    if (cuerpo.corte_id != null && !Number.isInteger(cuerpo.corte_id)) errores.corte_id = ['Indica el id numérico del corte.']
    if (Object.keys(errores).length) return error(400, errores)

    let corte = null
    let obligacion = null
    if (cuerpo.tipo === 'HISTORICO_OBLIGACION') {
      obligacion = db.obligaciones.find((o) => o.id === cuerpo.obligacion_id)
      if (!obligacion) return error(404, { detail: 'Obligación no encontrada.' })
    } else {
      corte = cuerpo.corte_id != null ? buscarCorte(cuerpo.corte_id) : cortesVisibles()[0]
      if (!corte) return error(404, { detail: 'Corte no encontrado.' })
    }
    const nombre = cuerpo.tipo === 'HISTORICO_OBLIGACION' ? `${NOMBRE_HISTORICO} ${obligacion.numero}` : TIPOS_REPORTE.find((t) => t.tipo === cuerpo.tipo).nombre
    const reporte = {
      id: Math.max(0, ...db.reportesComplementarios.map((r) => r.id)) + 1,
      tipo: cuerpo.tipo,
      nombre,
      corte_id: corte?.id ?? null,
      fecha_corte: corte?.fecha_corte ?? null,
      obligacion_id: obligacion?.id ?? null,
      formato: cuerpo.formato,
      filas: tabla(cuerpo.tipo, corte, obligacion).length - 1,
      generado_por: usuario.nombre,
      fecha_generacion: ahoraBogotaISO(),
    }
    db.reportesComplementarios = [...db.reportesComplementarios, reporte]
    persistir()
    return HttpResponse.json(reporte, { status: 201 })
  }),

  http.get(url(ENDPOINTS.reporteComplementarioDescarga(':id')), async ({ params }) => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const reporte = db.reportesComplementarios.find((r) => r.id === idDeRuta(params.id))
    if (!reporte) return error(404, { detail: 'Reporte no encontrado.' })
    const tipo = reporte.formato === 'PDF' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    return new HttpResponse(contenido(reporte), { status: 200, headers: { 'Content-Type': tipo, 'Content-Disposition': `attachment; filename="${nombreDeArchivo(reporte)}"` } })
  }),
]
