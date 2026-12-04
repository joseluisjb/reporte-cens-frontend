// Respaldos de los archivos para TransUnion (pantalla 18, RF34) del backend simulado (contrato 0.12, como el
// backend); SOLO Analista. Cada archivo generado trae su copia (`archivo.respaldo`); aquí se listan, se verifican
// (se vuelve a calcular la huella de la copia) y se descargan.
import { http, HttpResponse } from 'msw'
import { ENDPOINTS } from '../../lib/api/endpoints'
import { db, persistir } from '../db'
import { sha256Hex } from '../sha256'
import { ahoraBogotaISO, error, espera, exigirSesion, idDeRuta, SOLO_ANALISTA, url } from '../utilidades'
import { conRespaldo, contenidoDe, enWindows1252 } from './reporte'

const NO_ENCONTRADO = { detail: 'Respaldo no encontrado.' }

const archivoDelRespaldo = (id) => db.archivos.find((a) => a.respaldo && a.respaldo.id === idDeRuta(id)) ?? null
// Pagos del corte que se guardan con la copia (información fuente).
const pagosDelCorte = (fechaCorte) => db.obligaciones.reduce((suma, o) => suma + o.pagos.filter((p) => p.fecha_corte === fechaCorte).length, 0)

function aRespaldo(archivo) {
  const { respaldo } = conRespaldo(archivo)
  const verificacion = db.verificacionesRespaldo?.[respaldo.id] ?? null
  return {
    id: respaldo.id,
    archivo_id: archivo.id,
    nombre_archivo: `${archivo.nombre}.txt`,
    corte_id: archivo.corte_id,
    fecha_corte: archivo.fecha_corte,
    fecha_respaldo: respaldo.fecha_respaldo,
    usuario: archivo.generado_por,
    obligaciones_fuente: archivo.n_registros + (archivo.n_retenidas ?? 0),
    pagos: pagosDelCorte(archivo.fecha_corte),
    tamano_bytes: respaldo.tamano_bytes,
    hash_sha256: respaldo.hash_sha256,
    verificado_en: verificacion?.verificado_en ?? null,
    integro: verificacion?.integro ?? null,
    archivo_enviado: archivo.enviado,
  }
}

export const respaldosHandlers = [
  http.get(url(ENDPOINTS.respaldos), async () => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const lista = db.archivos.filter((a) => a.respaldo).map(aRespaldo)
    return HttpResponse.json(lista.sort((a, b) => Date.parse(b.fecha_respaldo) - Date.parse(a.fecha_respaldo) || b.id - a.id))
  }),

  http.post(url(ENDPOINTS.respaldoVerificar(':id')), async ({ params }) => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const archivo = archivoDelRespaldo(params.id)
    if (!archivo) return error(404, NO_ENCONTRADO)
    conRespaldo(archivo)
    const integro = sha256Hex(enWindows1252(contenidoDe(archivo))) === archivo.respaldo.hash_sha256
    db.verificacionesRespaldo = { ...db.verificacionesRespaldo, [archivo.respaldo.id]: { verificado_en: ahoraBogotaISO(), integro } }
    persistir()
    return HttpResponse.json(aRespaldo(archivo))
  }),

  http.get(url(ENDPOINTS.respaldoDescarga(':id')), async ({ params }) => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    if (respuesta) return respuesta
    const archivo = archivoDelRespaldo(params.id)
    if (!archivo) return error(404, NO_ENCONTRADO)
    conRespaldo(archivo)
    return new HttpResponse(enWindows1252(contenidoDe(archivo)), {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=windows-1252',
        'Content-Disposition': `attachment; filename="${archivo.nombre}.txt"`,
        'X-Hash-SHA256': archivo.respaldo.hash_sha256,
      },
    })
  }),
]
