// Iteración 3 · bloque E1 (contrato 0.10, propuesta): consulta avanzada y score en la tabla (RF32, RF42),
// exportación a Excel o CSV (RF33) y copia de respaldo del archivo plano (RF34). Los casos CP-E-xx son del
// plan de pruebas de Santiago (backend, docs/pruebas/plan-pruebas-iteracion3.md).
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { login } from '../features/auth/authService'
import { mapObligacionesFieldErrors } from '../features/obligations/obligationsMapper'
import { exportObligations, listObligations } from '../features/obligations/obligationsService'
import { leerFiltros, validarBusqueda, BUSQUEDA_VACIA } from '../features/obligations/obligationsValidation'
import { api } from '../lib/api'
import { API_URL } from '../lib/config'
import { db } from '../mocks/db'
import { calcularScore, semaforoDe } from '../mocks/score'
import { server } from '../mocks/server'
import { sha256Hex } from '../mocks/sha256'
import { expectCumpleContrato } from './contrato'
import { renderConSesion } from './renderApp'

const ANALISTA = ['jperez@example.com', 'Analista123']
const comoAnalista = () => login(...ANALISTA)
const numeros = (pagina) => pagina.items.map((o) => o.numeroObligacion)
const llamar = (url, opciones = {}) => api.get(url, { validateStatus: () => true, ...opciones })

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

describe('score del backend simulado (misma fórmula que ciclo/score.py)', () => {
  test.each([
    // CP-E-41 a CP-E-45: edad, veces en mora, saldo relativo → score y semáforo
    ['00', 0, 0, 0, 'VERDE'],
    ['14', 5, 1, 100, 'ROJO'],
    ['07', 2, 0.5, 47, 'AMARILLO'],
    ['01', 1, 0.2, 14.86, 'VERDE'],
    ['12', 10, 0.9, 91.29, 'ROJO'],
  ])('edad %s, %i veces, saldo relativo %d → %d (%s)', (edadMora, vecesEnMora, relativo, score, semaforo) => {
    const calculado = calcularScore({ edadMora, vecesEnMora, saldo: relativo * 1000, valorInicial: 1000 })
    expect(calculado).toBe(score)
    expect(semaforoDe(calculado)).toBe(semaforo)
  })

  test('saldo mayor que el inicial cuenta como 1, sin valor inicial vale 0 y los pesos cambian el resultado (CP-E-46, 47, 50)', () => {
    expect(calcularScore({ edadMora: '00', vecesEnMora: 0, saldo: 2000, valorInicial: 1000 })).toBe(30)
    expect(calcularScore({ edadMora: '00', vecesEnMora: 0, saldo: 2000, valorInicial: 0 })).toBe(0)
    expect(calcularScore({ edadMora: '07', vecesEnMora: 2, saldo: 500, valorInicial: 1000 }, { peso_edad_mora: 50, peso_historial: 25, peso_saldo_relativo: 25 })).toBe(47.5)
  })

  test('fronteras del semáforo sobre el entero redondeado (CP-E-53, CP-E-54)', () => {
    expect([33, 34, 66, 67].map(semaforoDe)).toEqual(['VERDE', 'AMARILLO', 'AMARILLO', 'ROJO'])
    expect([33.4, 33.6, null].map(semaforoDe)).toEqual(['VERDE', 'AMARILLO', null])
  })
})

describe('consulta avanzada (RF32, RF42)', () => {
  test('cada filtro nuevo llega con el nombre del contrato y se combina con Y', async () => {
    await comoAnalista()
    expect(numeros(await listObligations({ semaforo: 'ROJO' }))).toEqual(['2244-6410', '2250-0987'])
    expect(numeros(await listObligations({ scoreMin: 50 }))).toEqual(['2244-6410', '2250-0987', '2260-5543'])
    expect(numeros(await listObligations({ scoreMin: 50, scoreMax: 70 }))).toEqual(['2250-0987', '2260-5543'])
    // El mes es el del último corte en que se reportó: la Castigada recuperada cerró en agosto.
    expect(numeros(await listObligations({ mesHasta: '2026-08' }))).toEqual(['2241-3302'])
    expect((await listObligations({ mesDesde: '2026-09' })).total).toBe(11)
    expect(numeros(await listObligations({ numero: '2257' }))).toEqual(['2257-4156'])
    // CP-E-04: busca por el número completo y responde enmascarado.
    const porCedula = await listObligations({ identificacion: '8800000007' })
    expect(porCedula.items.map((o) => [o.numeroObligacion, o.identificacion])).toEqual([['2250-0987', '******0007']])
    // CP-E-05: combinados sin resultados
    expect(await listObligations({ semaforo: 'VERDE', estado: '03' })).toEqual({ items: [], total: 0 })
  })

  test('las cerradas no tienen score (CP-E-48) y cada fila trae su semáforo', async () => {
    await comoAnalista()
    const { items } = await listObligations({ limite: 100 })
    for (const o of items) {
      if (o.cerrada) expect([o.scoreRiesgo, o.semaforo]).toEqual([null, null])
      else expect(o.semaforo).toBe(semaforoDe(o.scoreRiesgo))
    }
    expect(items.find((o) => o.numeroObligacion === '2244-6410')).toMatchObject({ scoreRiesgo: 72.46, semaforo: 'ROJO' })
  })

  test('400 por campo (CP-E-06) cumple el contrato y se traduce a los nombres del formulario', async () => {
    await comoAnalista()
    const res = await llamar('/obligaciones/?desde=2026-09&hasta=2026-01&semaforo=AZUL&score_min=120')
    expect(res.status).toBe(400)
    expectCumpleContrato('get', '/obligaciones/', 400, res.data)
    expect(res.data).toEqual({
      hasta: ['El mes final no puede ser anterior al inicial.'],
      semaforo: ['Usa VERDE, AMARILLO o ROJO.'],
      score_min: ['Indica un score entre 0 y 100.'],
    })
    await expect(listObligations({ mesDesde: '2026-13' })).rejects.toMatchObject({ status: 400, fieldErrors: { desde: expect.any(String) } })
    expect(mapObligacionesFieldErrors({ desde: 'a', hasta: 'b', identificacion: 'c' })).toMatchObject({ mesDesde: 'a', mesHasta: 'b', identificacion: 'c' })
  })

  test('200 con filtros cumple ListaPaginada de ObligacionResumen (0.10)', async () => {
    await comoAnalista()
    const res = await llamar('/obligaciones/?semaforo=AMARILLO&desde=2026-01&hasta=2026-12')
    expect(res.status).toBe(200)
    expectCumpleContrato('get', '/obligaciones/', 200, res.data)
    expect(res.data.total).toBe(3)
    expect(res.data.resultados[0].notificacion_previa).toEqual({ estado: 'NO_REQUERIDA', fecha_envio: null, vence_el: null, puede_reportar: true })
  })

  test('filtros de la URL y validación del formulario', () => {
    const f = leerFiltros(new URLSearchParams('mes_desde=2026-01&mes_hasta=2026-13&numero=2257&semaforo=ROJO&score_min=50.5&score_max=200&identificacion=123'))
    expect(f).toMatchObject({ mesDesde: '2026-01', mesHasta: '', numero: '2257', semaforo: 'ROJO', scoreMin: 50.5, scoreMax: null })
    // La identificación no se lee de la URL.
    expect(f).not.toHaveProperty('identificacion')
    expect(validarBusqueda(BUSQUEDA_VACIA)).toEqual({})
    expect(validarBusqueda({ ...BUSQUEDA_VACIA, mesDesde: '2026-09', mesHasta: '2026-01', identificacion: '12 34', scoreMin: '80', scoreMax: '20' })).toEqual({
      mesHasta: 'El mes final no puede ser anterior al inicial.',
      identificacion: 'Escribe solo números, letras o guiones, hasta 20 caracteres.',
      scoreMax: 'El máximo no puede ser menor que el mínimo.',
    })
    expect(validarBusqueda({ ...BUSQUEDA_VACIA, scoreMin: '33,5', scoreMax: '101' })).toEqual({ scoreMax: 'Indica un número entre 0 y 100.' })
  })
})

describe('exportación (RF33)', () => {
  test('xlsx con los mismos filtros de la lista, sin paginar, y el nombre del servidor (CP-E-08, CP-E-10)', async () => {
    await comoAnalista()
    let pedida = null
    server.events.on('request:start', ({ request }) => {
      if (request.url.includes('/exportar/')) pedida = new URL(request.url).searchParams
    })
    const resultado = await exportObligations({ formato: 'xlsx', semaforo: 'ROJO', estado: '06', cuotasMoraMin: 2 })
    server.events.removeAllListeners()
    expect(Object.fromEntries(pedida)).toEqual({ formato: 'xlsx', semaforo: 'ROJO', estado_tu: '06', cuotas_mora_min: '2' })
    expect(resultado).toEqual({ nombre: expect.stringMatching(/^obligaciones_\d{8}\.xlsx$/), filas: 1 })
    const blob = crear.mock.calls[0][0]
    const bytes = new Uint8Array(await blob.arrayBuffer())
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe('PK') // un ZIP (.xlsx)
    const texto = new TextDecoder().decode(bytes)
    expect(texto).toContain('N° Obligación')
    expect(texto).toContain('2244-6410')
    expect(texto).toContain('******0008') // CP-E-11: la identificación sale enmascarada
    expect(click).toHaveBeenCalled()
  })

  test('csv para Excel en español: BOM, punto y coma y coma decimal (CP-E-09)', async () => {
    await comoAnalista()
    const res = await llamar('/obligaciones/exportar/?formato=csv&semaforo=ROJO', { responseType: 'text' })
    expect(res.status).toBe(200)
    expect(res.headers['content-disposition']).toMatch(/^attachment; filename="obligaciones_\d{8}\.csv"$/)
    expect(res.headers['x-total-filas']).toBe('2')
    const lineas = res.data.replace(/^﻿/, '').trim().split('\r\n')
    expect(lineas[0]).toBe('N° Obligación;Titular;NIT/CC;Estado TU;Edad mora;Saldo;Valor mora;Score;Semáforo')
    expect(lineas[1]).toBe('2244-6410;Transportes Catatumbo S.A.S.;******0008;06 Castigada;08;2980000;1520000;72,46;Riesgo alto')
    expect(lineas).toHaveLength(3)
  })

  test('formato no válido (CP-E-13), filtro inválido y corte que no existe (CP-E-12) cumplen el contrato', async () => {
    await comoAnalista()
    const sinFormato = await llamar('/obligaciones/exportar/?formato=pdf&semaforo=AZUL')
    expect(sinFormato.status).toBe(400)
    expectCumpleContrato('get', '/obligaciones/exportar/', 400, sinFormato.data)
    expect(sinFormato.data).toEqual({ semaforo: ['Usa VERDE, AMARILLO o ROJO.'], formato: ['Elige xlsx o csv.'] })
    const sinCorte = await llamar('/obligaciones/exportar/?formato=csv&corte_id=99')
    expect(sinCorte.status).toBe(404)
    expectCumpleContrato('get', '/obligaciones/exportar/', 404, sinCorte.data)
    await expect(exportObligations({ formato: 'xlsx', corteId: 99 })).rejects.toMatchObject({ status: 404, message: 'Corte no encontrado.' })
  })

  test('el Administrador recibe 403', async () => {
    await login('rmartinez@example.com', 'Admin12345')
    expect((await llamar('/obligaciones/exportar/?formato=csv')).status).toBe(403)
  })
})

describe('respaldo del archivo (RF34)', () => {
  const generar = async () => {
    await api.post('/extracciones/2/validar/')
    const { data } = await api.post('/extracciones/2/archivo/')
    return data
  }

  test('al generar, el archivo trae su respaldo y la copia tiene la misma huella (CP-E-14, CP-E-17)', async () => {
    await comoAnalista()
    const archivo = await generar()
    expectCumpleContrato('post', '/extracciones/{id}/archivo/', 201, archivo)
    expect(archivo.respaldo).toMatchObject({ id: 1, hash_sha256: expect.stringMatching(/^[0-9a-f]{64}$/), almacenamiento: 'ORACLE_BLOB' })
    const copia = await llamar(`/archivos/${archivo.id}/respaldo/`, { responseType: 'arraybuffer' })
    expect(copia.status).toBe(200)
    expect(copia.headers['x-hash-sha256']).toBe(archivo.respaldo.hash_sha256)
    const descargado = await llamar(`/archivos/${archivo.id}/descarga/`, { responseType: 'arraybuffer' })
    expect(sha256Hex(new Uint8Array(descargado.data))).toBe(archivo.respaldo.hash_sha256)
    expect(new Uint8Array(copia.data).length).toBe(archivo.respaldo.tamano_bytes)
    // GET /archivos/ también lo trae
    const lista = await llamar('/archivos/')
    expectCumpleContrato('get', '/archivos/', 200, lista.data)
  })

  test('un archivo anterior a la Iteración 3 no tiene copia: 404 con el mensaje del contrato', async () => {
    await comoAnalista()
    const res = await llamar('/archivos/2/respaldo/')
    expect(res.status).toBe(404)
    expectCumpleContrato('get', '/archivos/{id}/respaldo/', 404, res.data)
    expect(res.data).toEqual({ detail: 'Este archivo no tiene copia de respaldo.' })
  })
})

describe('pantalla 9 · búsqueda avanzada, score y exportación', () => {
  const tabla = () => screen.getByRole('table', { name: 'Obligaciones y estados' })
  const numerosEnTabla = () =>
    within(tabla())
      .getAllByRole('button', { name: /^Ver el detalle/ })
      .map((b) => b.textContent)
  const abrir = async (ruta = '/obligaciones') => {
    await renderConSesion(ruta, ...ANALISTA)
    await screen.findByRole('table', { name: 'Obligaciones y estados' })
  }

  test('la columna Score muestra el número y el texto del semáforo, y «Sin score» en las cerradas (RF42, CP-E-57)', async () => {
    await abrir()
    const fila = (numero) => within(tabla()).getByRole('button', { name: `Ver el detalle de la obligación ${numero}` }).closest('tr')
    expect(within(tabla()).getByRole('columnheader', { name: 'Score de riesgo' })).toBeInTheDocument()
    expect(fila('2244-6410')).toHaveTextContent('72,46· Riesgo alto')
    expect(fila('2258-7731')).toHaveTextContent('38,92· Riesgo medio')
    expect(fila('2263-9004')).toHaveTextContent('30· Riesgo bajo')
    expect(fila('2259-1092')).toHaveTextContent('Sin score')
  })

  test('llega desde el dashboard con ?semaforo=ROJO: tabla filtrada y la búsqueda avanzada abierta (RF39)', async () => {
    await abrir('/obligaciones?semaforo=ROJO')
    await waitFor(() => expect(numerosEnTabla()).toEqual(['2244-6410', '2250-0987']))
    const panel = screen.getByRole('region', { name: 'Búsqueda avanzada' })
    expect(within(panel).getByRole('button', { name: /Búsqueda avanzada/ })).toHaveAttribute('aria-expanded', 'true')
    expect(within(panel).getByRole('button', { name: /Búsqueda avanzada/ })).toHaveTextContent('1 filtro en uso')
    expect(within(panel).getByLabelText('Semáforo del score')).toHaveValue('ROJO')
  })

  test('aplica la cédula, el número y el rango del score; valida antes de consultar y «Limpiar» quita todo', async () => {
    const pedidas = []
    server.events.on('request:start', ({ request }) => {
      if (request.url.includes('/obligaciones/?')) pedidas.push(new URL(request.url).searchParams)
    })
    await abrir()
    const panel = screen.getByRole('region', { name: 'Búsqueda avanzada' })
    await userEvent.click(within(panel).getByRole('button', { name: /Búsqueda avanzada/ }))
    await userEvent.type(within(panel).getByLabelText('Score mínimo'), '80')
    await userEvent.type(within(panel).getByLabelText('Score máximo'), '20')
    await userEvent.click(within(panel).getByRole('button', { name: 'Aplicar' }))
    expect(within(panel).getByLabelText('Score máximo')).toHaveAccessibleDescription('El máximo no puede ser menor que el mínimo.')

    await userEvent.clear(within(panel).getByLabelText('Score mínimo'))
    await userEvent.clear(within(panel).getByLabelText('Score máximo'))
    await userEvent.type(within(panel).getByLabelText('NIT o cédula del titular'), '0007')
    await userEvent.click(within(panel).getByRole('button', { name: 'Aplicar' }))
    await waitFor(() => expect(numerosEnTabla()).toEqual(['2250-0987']))
    expect(Object.fromEntries(pedidas.at(-1))).toMatchObject({ identificacion: '0007' })

    await userEvent.click(within(screen.getByRole('region', { name: 'Búsqueda avanzada' })).getByRole('button', { name: 'Limpiar' }))
    await waitFor(() => expect(numerosEnTabla()).toHaveLength(12))
    expect(pedidas.at(-1).has('identificacion')).toBe(false)
    server.events.removeAllListeners()
  })

  test('«Exportar» manda los filtros de la tabla y avisa la descarga; si falla, muestra el mensaje (RF33, CP-E-40)', async () => {
    let pedida = null
    server.events.on('request:start', ({ request }) => {
      if (request.url.includes('/exportar/')) pedida = new URL(request.url).searchParams
    })
    await abrir('/obligaciones?estado=01&semaforo=AMARILLO')
    await waitFor(() => expect(numerosEnTabla()).toEqual(['2258-7731', '2260-5543', '2262-3318']))
    await userEvent.click(screen.getByRole('button', { name: 'Exportar la consulta a Excel' }))
    expect(await screen.findByText(/^Descarga iniciada: obligaciones_\d{8}\.xlsx \(3 obligaciones\)\.$/)).toBeInTheDocument()
    expect(Object.fromEntries(pedida)).toEqual({ formato: 'xlsx', estado_tu: '01', semaforo: 'AMARILLO' })
    server.events.removeAllListeners()

    server.use(http.get(`${API_URL}/obligaciones/exportar/`, () => HttpResponse.json({ detail: 'La consulta tiene más de 50000 filas. Agrega filtros para exportarla.' }, { status: 413 })))
    await userEvent.click(screen.getByRole('button', { name: 'Exportar la consulta a CSV' }))
    expect(await screen.findByText('No se pudo exportar la consulta. La consulta tiene más de 50000 filas. Agrega filtros para exportarla.')).toBeInTheDocument()
  })

  test('sin resultados no se puede exportar', async () => {
    await renderConSesion('/obligaciones?estado=03&semaforo=VERDE', ...ANALISTA)
    expect(await screen.findByText('No hay obligaciones que coincidan con el filtro.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Exportar la consulta a Excel' })).toBeDisabled()
  })
})

describe('pantalla 12 · copia de respaldo (RF34)', () => {
  test('el archivo recién generado muestra su copia y la descarga; la lista ofrece «Respaldo»', async () => {
    await renderConSesion('/reporte', ...ANALISTA)
    await screen.findByRole('list', { name: 'Validaciones antes de generar' })
    await screen.findByRole('table', { name: 'Archivos generados' })
    // El archivo del 30/09 es anterior: no tiene copia.
    expect(screen.queryByRole('button', { name: 'Descargar la copia de respaldo del archivo SSRXXXXXX20260930' })).not.toBeInTheDocument()

    await userEvent.click(await screen.findByRole('button', { name: 'Validar corte' }))
    await screen.findByText('Corte validado: ya puedes generar el archivo para TransUnion.')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Generar archivo para TransUnion' })).toBeEnabled())
    await userEvent.click(screen.getByRole('button', { name: 'Generar archivo para TransUnion' }))
    const tarjeta = await screen.findByRole('region', { name: 'Archivo generado' })
    const respaldo = within(tarjeta).getByRole('region', { name: 'Copia de respaldo' })
    const archivo = db.archivos.at(-1)
    expect(respaldo).toHaveTextContent(`Huella digital (SHA-256)${archivo.respaldo.hash_sha256.slice(0, 12)}…${archivo.respaldo.hash_sha256.slice(-8)}`)
    expect(within(respaldo).getByTitle(archivo.respaldo.hash_sha256)).toBeInTheDocument()

    await userEvent.click(within(respaldo).getByRole('button', { name: 'Descargar respaldo' }))
    expect(await screen.findByText(`Descarga iniciada: ${archivo.nombre}.`)).toBeInTheDocument()
    expect(within(screen.getByRole('table', { name: 'Archivos generados' })).getByRole('button', { name: `Descargar la copia de respaldo del archivo ${archivo.nombre}` })).toBeInTheDocument()
  })
})
