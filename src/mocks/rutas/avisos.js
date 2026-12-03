// Aviso previo al deudor (pantalla 19, RF36, RF37) y revisión jurídica (pantalla 23, guía C-41) del backend
// simulado. Propuestas del contrato 0.11; SOLO Analista. La lógica está en ./cumplimiento.js.
import { http, HttpResponse } from 'msw'
import { ENDPOINTS } from '../../lib/api/endpoints'
import { SIN_CELULAR, sumarDias } from '../datos/iteracion3'
import { db, persistir } from '../db'
import { error, espera, exigirSesion, hoyLocalISO, leerCuerpo, SOLO_ANALISTA, url } from '../utilidades'
import { aAviso, candidatosAviso, casosJuridicos, corteActual, panelAvisos, proximoCorte } from './cumplimiento'

const FECHA = /^\d{4}-\d{2}-\d{2}$/
const MEDIOS = ['CORREO', 'SMS', 'CARTA']
const DECISIONES = ['REPORTAR', 'NO_REPORTAR']

// «Hoy» del mundo simulado para los avisos: diez días después del último corte, para que un aviso enviado
// desde la pantalla alcance el próximo corte (los datos del mock se quedan en septiembre y octubre).
export const hoyAvisos = () => sumarDias(corteActual(), 10)

const buscarCandidato = (numero) => {
  const fecha = proximoCorte()
  return candidatosAviso(fecha).find(({ o }) => o.numero === numero) ?? candidatosAviso(corteActual()).find(({ o }) => o.numero === numero) ?? null
}

function nuevoAviso(numero, medio, fecha, usuario) {
  const aviso = { id: Math.max(0, ...db.avisosPrevios.map((a) => a.id)) + 1, numero, fecha, medio, estado: medio === 'CARTA' ? 'ENTREGADO' : 'ENVIADO', enviado_por: usuario.nombre }
  db.avisosPrevios = [...db.avisosPrevios, aviso]
  return aviso
}

export const avisosHandlers = [
  http.get(url(ENDPOINTS.avisosPrevios), async ({ request }) => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const fecha = (new URL(request.url).searchParams.get('fecha_corte') ?? '').trim()
    if (fecha && !FECHA.test(fecha)) return error(400, { fecha_corte: ['Escribe la fecha como AAAA-MM-DD.'] })
    return HttpResponse.json(panelAvisos(fecha || proximoCorte()))
  }),

  http.post(url(ENDPOINTS.avisosPrevios), async ({ request }) => {
    await espera()
    const { respuesta, usuario } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const cuerpo = (await leerCuerpo(request)) ?? {}
    const errores = {}
    if (!MEDIOS.includes(cuerpo.medio)) errores.medio = ['Elige el medio de contacto.']
    if (cuerpo.medio === 'CARTA') {
      if (!cuerpo.fecha_entrega) errores.fecha_entrega = ['Selecciona la fecha de entrega.']
      else if (!FECHA.test(cuerpo.fecha_entrega)) errores.fecha_entrega = ['Escribe la fecha como AAAA-MM-DD.']
      else if (cuerpo.fecha_entrega > hoyLocalISO()) errores.fecha_entrega = ['La fecha de entrega no puede ser posterior a hoy.']
    }
    if (!cuerpo.numero_obligacion) errores.numero_obligacion = ['Indica la obligación.']
    if (Object.keys(errores).length) return error(400, errores)
    const candidato = buscarCandidato(cuerpo.numero_obligacion)
    if (!candidato) return error(404, { detail: 'La obligación no está en mora o no existe.' })
    if (cuerpo.medio === 'SMS' && SIN_CELULAR.has(cuerpo.numero_obligacion)) return error(422, { detail: 'El titular no tiene celular registrado. Elige otro medio.', code: 'sin_contacto' })
    const aviso = nuevoAviso(cuerpo.numero_obligacion, cuerpo.medio, cuerpo.medio === 'CARTA' ? cuerpo.fecha_entrega : hoyAvisos(), usuario)
    persistir()
    return HttpResponse.json(aAviso(aviso), { status: 201 })
  }),

  http.post(url(ENDPOINTS.avisosPreviosMasivo), async ({ request }) => {
    await espera()
    const { respuesta, usuario } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const { fecha_corte: fecha } = (await leerCuerpo(request)) ?? {}
    if (!fecha || !FECHA.test(fecha)) return error(400, { fecha_corte: ['Escribe la fecha como AAAA-MM-DD.'] })
    const pendientes = panelAvisos(fecha).obligaciones.filter((o) => o.situacion === 'SIN_AVISO')
    for (const o of pendientes) nuevoAviso(o.numero_obligacion, 'CORREO', hoyAvisos(), usuario)
    persistir()
    return HttpResponse.json({ enviados: pendientes.length, numeros_obligacion: pendientes.map((o) => o.numero_obligacion) })
  }),

  http.get(url(ENDPOINTS.revisionJuridica), async () => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    return respuesta ?? HttpResponse.json(casosJuridicos())
  }),

  http.put(url('/revision-juridica/:numero/'), async ({ params, request }) => {
    await espera()
    const { respuesta, usuario } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const numero = decodeURIComponent(params.numero)
    const { obligaciones, proximas } = casosJuridicos()
    if (![...obligaciones, ...proximas].some((c) => c.numero_obligacion === numero)) return error(404, { detail: 'Esta obligación no tiene alerta jurídica.' })
    const cuerpo = (await leerCuerpo(request)) ?? {}
    const errores = {}
    const referencia = String(cuerpo.referencia ?? '').trim()
    const observacion = String(cuerpo.observacion ?? '').trim()
    if (!DECISIONES.includes(cuerpo.decision)) errores.decision = ['Selecciona la decisión de jurídica.']
    if (!referencia) errores.referencia = ['Ingresa la referencia del concepto de jurídica.']
    else if (referencia.length > 80) errores.referencia = ['La referencia admite hasta 80 caracteres.']
    if (!cuerpo.fecha || !FECHA.test(cuerpo.fecha)) errores.fecha = ['Selecciona la fecha del concepto.']
    else if (cuerpo.fecha > hoyLocalISO()) errores.fecha = ['La fecha del concepto no puede ser posterior a hoy.']
    if (observacion.length > 200) errores.observacion = ['La observación admite hasta 200 caracteres.']
    if (Object.keys(errores).length) return error(400, errores)
    db.conceptosJuridicos = { ...db.conceptosJuridicos, [numero]: { decision: cuerpo.decision, referencia, fecha: cuerpo.fecha, observacion, registrado_por: usuario.nombre } }
    persistir()
    const actualizado = casosJuridicos()
    return HttpResponse.json([...actualizado.obligaciones, ...actualizado.proximas].find((c) => c.numero_obligacion === numero))
  }),
]
