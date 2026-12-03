// Iteración 3 · RF34 (contrato 0.11, mockups de la Iteración 3, pantalla 18): copia de respaldo del archivo
// para TransUnion y de su información fuente, guardada al generarlo; sin ella no se registra el envío.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { login } from '../features/auth/authService'
import { downloadBackup, listBackups, verifyBackup } from '../features/backups/backupsService'
import { api } from '../lib/api'
import { API_URL } from '../lib/config'
import { db } from '../mocks/db'
import { server } from '../mocks/server'
import { sha256Hex } from '../mocks/sha256'
import { expectCumpleContrato } from './contrato'
import { renderConSesion } from './renderApp'

const ANALISTA = ['jperez@example.com', 'Analista123']
const comoAnalista = () => login(...ANALISTA)
const llamar = (metodo, url, opciones = {}) => api.request({ method: metodo, url, validateStatus: () => true, ...opciones })

// jsdom no trae createObjectURL: se usa una subclase de URL que sí lo tiene, sin tocar la global.
let crear, click
beforeEach(() => {
  crear = vi.fn(() => 'blob:archivo')
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = crear
    static revokeObjectURL = vi.fn()
  })
  click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const generar = async () => {
  await api.post('/extracciones/2/validar/')
  const { data } = await api.post('/extracciones/2/archivo/')
  return data
}

describe('respaldos en el backend simulado (contrato 0.11)', () => {
  test('GET /respaldos/ cumple el contrato: los dos archivos iniciales, el del 31/08 ya verificado', async () => {
    await comoAnalista()
    const res = await llamar('get', '/respaldos/')
    expect(res.status).toBe(200)
    expectCumpleContrato('get', '/respaldos/', 200, res.data)
    expect(res.data.map((r) => [r.id, r.fecha_corte, r.nombre_archivo, r.integro, r.archivo_enviado])).toEqual([
      [2, '2026-09-30', 'SSRXXXXXX20260930.txt', null, false],
      [1, '2026-08-31', 'SSR00112320260831.txt', true, true],
    ])
    expect(res.data[0]).toMatchObject({ obligaciones_fuente: 11, usuario: 'Juan Pérez', hash_sha256: expect.stringMatching(/^[0-9a-f]{64}$/) })
  })

  test('al generar, el archivo trae su respaldo y la copia es igual byte a byte a la descarga', async () => {
    await comoAnalista()
    const archivo = await generar()
    expectCumpleContrato('post', '/extracciones/{id}/archivo/', 201, archivo)
    expect(archivo).toMatchObject({ n_retenidas: 0, respaldo: { id: 3, hash_sha256: expect.stringMatching(/^[0-9a-f]{64}$/) } })
    const copia = await llamar('get', `/respaldos/${archivo.respaldo.id}/descarga/`, { responseType: 'arraybuffer' })
    expect(copia.status).toBe(200)
    expect(copia.headers['x-hash-sha256']).toBe(archivo.respaldo.hash_sha256)
    const descargado = await llamar('get', `/archivos/${archivo.id}/descarga/`, { responseType: 'arraybuffer' })
    expect(sha256Hex(new Uint8Array(descargado.data))).toBe(archivo.respaldo.hash_sha256)
    expect(new Uint8Array(copia.data).length).toBe(archivo.respaldo.tamano_bytes)
    expectCumpleContrato('get', '/archivos/', 200, (await llamar('get', '/archivos/')).data)
  })

  test('verificar recalcula la huella y deja la fecha; 404 si no existe; el Administrador recibe 403', async () => {
    await comoAnalista()
    const res = await llamar('post', '/respaldos/2/verificar/')
    expect(res.status).toBe(200)
    expectCumpleContrato('post', '/respaldos/{id}/verificar/', 200, res.data)
    expect(res.data).toMatchObject({ id: 2, integro: true, verificado_en: expect.any(String) })
    const noExiste = await llamar('post', '/respaldos/99/verificar/')
    expect(noExiste.status).toBe(404)
    expectCumpleContrato('post', '/respaldos/{id}/verificar/', 404, noExiste.data)
    await login('rmartinez@example.com', 'Admin12345')
    expect((await llamar('get', '/respaldos/')).status).toBe(403)
  })

  test('sin copia de respaldo no se registra el envío (409 sin_respaldo)', async () => {
    await comoAnalista()
    const archivo = await generar()
    db.entidad = { ...db.entidad, tipo_entidad: '001', codigo_entidad: '123', codigo_sucursal: 'A1B2C3' }
    Object.assign(db.archivos.find((a) => a.id === archivo.id), { apto_envio: true, motivo_no_apto: null, respaldo: null })
    const res = await llamar('post', '/extracciones/2/registrar-envio/', { data: {} })
    expect(res.status).toBe(409)
    expectCumpleContrato('post', '/extracciones/{id}/registrar-envio/', 409, res.data)
    expect(res.data).toEqual({ detail: 'El archivo no tiene copia de respaldo: vuelve a generarlo.', code: 'sin_respaldo' })
  })

  test('el servicio traduce, verifica y descarga con el nombre del servidor', async () => {
    await comoAnalista()
    const [ultimo] = await listBackups()
    expect(ultimo).toMatchObject({ id: 2, nombreArchivo: 'SSRXXXXXX20260930.txt', fechaCorte: '2026-09-30', integro: null, verificadoEn: null, archivoEnviado: false })
    expect(ultimo.fecha).toBeInstanceOf(Date)
    expect(await verifyBackup(2)).toMatchObject({ integro: true, verificadoEn: expect.any(Date) })
    expect(await downloadBackup(ultimo)).toBe('SSRXXXXXX20260930.txt')
    expect(crear).toHaveBeenCalledWith(expect.any(Blob))
    expect(click).toHaveBeenCalled()
  })
})

describe('pantalla 18 · Respaldos de los Reportes', () => {
  const abrir = async () => {
    await renderConSesion('/respaldos', ...ANALISTA)
    await screen.findByRole('heading', { name: 'Respaldos de los Reportes', level: 1 })
    return screen.findByRole('table', { name: 'Respaldos de los reportes' })
  }
  const filaDe = (tabla, corte) => within(tabla).getByText(corte).closest('tr')

  test('muestra los indicadores, el contenido, la huella y el estado de cada respaldo', async () => {
    const tabla = await abrir()
    expect(screen.getByText(/Sin esa copia no se puede registrar el envío/)).toBeInTheDocument()
    const kpis = screen.getByRole('list', { name: 'Resumen de los respaldos' })
    expect(within(kpis).getAllByRole('listitem').map((li) => li.textContent)[0]).toBe('2Respaldos guardados')
    expect(within(kpis).getAllByRole('listitem')[1]).toHaveTextContent('30/09/2026Último corte respaldado01/10/2026 09:20')
    const fila = filaDe(tabla, '30/09/2026')
    expect(fila).toHaveTextContent('SSRXXXXXX20260930.txt')
    expect(fila).toHaveTextContent('Archivo + datos fuente: 11 obligaciones, 1 pago y parámetros del corte')
    expect(fila).toHaveTextContent('Sin verificar')
    expect(fila).toHaveTextContent('Sin enviar')
    expect(filaDe(tabla, '31/08/2026')).toHaveTextContent('Íntegro')
    expect(filaDe(tabla, '31/08/2026')).toHaveTextContent('Enviado')
  })

  test('«Verificar» marca el respaldo como íntegro y lo avisa; «Descargar» baja la copia', async () => {
    const tabla = await abrir()
    await userEvent.click(within(tabla).getByRole('button', { name: 'Verificar el respaldo del corte 30/09/2026' }))
    expect(await screen.findByText('La huella coincide: el respaldo del corte 30/09/2026 está íntegro.')).toBeInTheDocument()
    await waitFor(() => expect(filaDe(tabla, '30/09/2026')).toHaveTextContent('Íntegro'))
    await userEvent.click(within(tabla).getByRole('button', { name: 'Descargar el respaldo del corte 30/09/2026' }))
    expect(await screen.findByText('Descarga iniciada: SSRXXXXXX20260930.txt.')).toBeInTheDocument()
  })

  test('si falla la carga, muestra el error y deja reintentar', async () => {
    server.use(http.get(`${API_URL}/respaldos/`, () => HttpResponse.json({ detail: 'Error del servidor.' }, { status: 500 }), { once: true }))
    await renderConSesion('/respaldos', ...ANALISTA)
    expect(await screen.findByText(/No se pudieron cargar los respaldos/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('table', { name: 'Respaldos de los reportes' })).toBeInTheDocument()
  })
})

describe('pantalla 12 · copia de respaldo del archivo generado', () => {
  test('el archivo recién generado muestra su copia, la descarga y enlaza a Respaldos', async () => {
    await renderConSesion('/reporte', ...ANALISTA)
    await screen.findByRole('list', { name: 'Validaciones antes de generar' })
    await screen.findByRole('table', { name: 'Archivos generados' })
    await userEvent.click(await screen.findByRole('button', { name: 'Validar corte' }))
    await screen.findByText('Corte validado: ya puedes generar el archivo para TransUnion.')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Generar archivo para TransUnion' })).toBeEnabled())
    await userEvent.click(screen.getByRole('button', { name: 'Generar archivo para TransUnion' }))
    const tarjeta = await screen.findByRole('region', { name: 'Archivo generado' })
    const respaldo = within(tarjeta).getByRole('region', { name: 'Copia de respaldo' })
    const archivo = db.archivos.at(-1)
    expect(respaldo).toHaveTextContent(`Huella digital (SHA-256)${archivo.respaldo.hash_sha256.slice(0, 12)}…${archivo.respaldo.hash_sha256.slice(-8)}`)
    expect(within(respaldo).getByRole('link', { name: 'Ver todos los respaldos' })).toHaveAttribute('href', '/respaldos')
    await userEvent.click(within(respaldo).getByRole('button', { name: 'Descargar respaldo' }))
    expect(await screen.findByText(`Descarga iniciada: ${archivo.nombre}.txt.`)).toBeInTheDocument()
    // La lista ofrece «Respaldo» en las dos versiones del corte (la inicial y la recién generada).
    expect(within(screen.getByRole('table', { name: 'Archivos generados' })).getAllByRole('button', { name: `Descargar la copia de respaldo del archivo ${archivo.nombre}` })).toHaveLength(2)
  })
})
