// Iteración 3 · RF32 y RF33 (contrato 0.11, mockups de la Iteración 3, pantallas 16 y 17): consulta en pantalla
// de una obligación y reportes complementarios en Excel o PDF.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { login } from '../features/auth/authService'
import { getObligationCompliance, getObligationReports, listObligations } from '../features/inquiry/inquiryService'
import { generateReport, getReportTypes, listReports } from '../features/supplementary-reports/supplementaryReportsService'
import { api } from '../lib/api'
import { API_URL } from '../lib/config'
import { db } from '../mocks/db'
import { server } from '../mocks/server'
import { expectCumpleContrato, expectPeticionCumpleContrato } from './contrato'
import { renderConSesion } from './renderApp'

const ANALISTA = ['jperez@example.com', 'Analista123']
const comoAnalista = () => login(...ANALISTA)
const llamar = (metodo, url, opciones = {}) => api.request({ method: metodo, url, validateStatus: () => true, ...opciones })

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

describe('consulta de obligación en el backend simulado (RF32)', () => {
  test('GET /obligaciones/{id}/reportes/ y /cumplimiento/ cumplen el contrato; 404 si no existe', async () => {
    await comoAnalista()
    const reportes = await llamar('get', '/obligaciones/1/reportes/')
    expectCumpleContrato('get', '/obligaciones/{id}/reportes/', 200, reportes.data)
    expect(reportes.data.map((r) => r.fecha_corte)).toEqual(['2026-09-30', '2026-08-31'])
    const cumplimiento = await llamar('get', '/obligaciones/6/cumplimiento/')
    expectCumpleContrato('get', '/obligaciones/{id}/cumplimiento/', 200, cumplimiento.data)
    // El correo rebotó y la carta llegó a tiempo: puede reportarse en negativo (20 días calendario, guía C-39).
    expect(cumplimiento.data).toMatchObject({ fecha_corte: '2026-09-30', en_mora: true, situacion_aviso: 'A_TIEMPO', puede_reportar_desde: '2026-09-17', retencion: null })
    expect(cumplimiento.data.avisos.map((a) => [a.fecha, a.medio, a.estado])).toEqual([
      ['2026-08-28', 'CARTA', 'ENTREGADO'],
      ['2026-08-25', 'CORREO', 'REBOTADO'],
    ])
    expect(cumplimiento.data.avisos[1].contacto).toBe('c•••••@example.com')
    expect((await llamar('get', '/obligaciones/99/cumplimiento/')).status).toBe(404)
  })

  test('la búsqueda encuentra por los últimos dígitos de la identificación', async () => {
    await comoAnalista()
    expect((await listObligations({ q: '0007' })).items.map((o) => o.numeroObligacion)).toEqual(['2250-0987'])
    expect((await listObligations({ q: '2257' })).items.map((o) => o.numeroObligacion)).toEqual(['2257-4156'])
  })

  test('el servicio traduce los archivos y el cumplimiento (una cerrada no está en mora)', async () => {
    await comoAnalista()
    expect((await getObligationReports(9))[0]).toMatchObject({ fechaCorte: '2026-08-31', nombre: 'SSR00112320260831', enviado: true })
    expect(await getObligationCompliance(3)).toMatchObject({ enMora: false, situacionAviso: null, retencion: null, avisos: [] })
  })
})

describe('pantalla 16 · Consulta de Obligación', () => {
  const abrir = async (ruta = '/consulta') => {
    await renderConSesion(ruta, ...ANALISTA)
    await screen.findByRole('heading', { name: 'Consulta de Obligación', level: 1 })
    return screen.findByRole('table', { name: 'Obligaciones para consultar' })
  }

  test('busca y consulta: datos, aviso previo, histórico, reportes y avisos', async () => {
    const tabla = await abrir()
    expect(await screen.findByText('12 obligaciones')).toBeInTheDocument()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar obligación' }), 'palmas')
    await waitFor(() => expect(within(tabla).getAllByRole('row')).toHaveLength(2))
    await userEvent.click(within(tabla).getByRole('button', { name: 'Consultar la obligación 2262-3318' }))

    const detalle = await screen.findByRole('region', { name: 'Obligación 2262-3318' })
    expect(detalle).toHaveTextContent('Centro Educativo Las Palmas · ******0006 · Concepto Cuota financiación energía recargable')
    expect(detalle).toHaveTextContent('En reclamo')
    expect(within(detalle).getByText('Valor en mora').parentElement).toHaveTextContent('$320.000')
    expect(within(detalle).getByRole('note')).toHaveTextContent('Aviso previo: 28/08/2026 por carta a la dirección (Dirección registrada en el sistema comercial (•••18)) · A tiempo Puede reportarse en negativo en el corte 30/09/2026.')
    expect(within(within(detalle).getByRole('table', { name: 'Histórico de estados' })).getAllByRole('row')).toHaveLength(5)
    expect(within(within(detalle).getByRole('table', { name: 'Reportes a TransUnion' })).getAllByRole('row').map((r) => r.textContent)[1]).toMatch(/^30\/09\/2026SSRXXXXXX20260930/)
    expect(within(within(detalle).getByRole('table', { name: 'Avisos previos enviados' })).getAllByRole('row')[2]).toHaveTextContent('25/08/2026Correo electrónicoc•••••@example.comRebotado')
  })

  test('una obligación al día sin avisos lo dice; exporta el histórico en PDF', async () => {
    await abrir('/consulta?obligacion=10')
    const detalle = await screen.findByRole('region', { name: 'Obligación 2263-9004' })
    expect(within(within(detalle).getByRole('table', { name: 'Reportes a TransUnion' })).getAllByRole('row')).toHaveLength(2) // ingresó el 30/09
    expect(detalle).toHaveTextContent('No se le ha enviado ningún aviso.')
    expect(within(detalle).queryByRole('note')).not.toBeInTheDocument() // al día: sin nota de aviso previo
    await userEvent.click(within(detalle).getByRole('button', { name: 'Exportar el histórico en PDF' }))
    expect(await screen.findByText(/^Histórico de 2263-9004 exportado: historico_2263-9004_\d{8}\.pdf\.$/)).toBeInTheDocument()
    expect(db.reportesComplementarios.at(-1)).toMatchObject({ tipo: 'HISTORICO_OBLIGACION', obligacion_id: 10, formato: 'PDF', filas: 1 })
    expect(click).toHaveBeenCalled()
  })

  test('si la obligación no existe, muestra el error', async () => {
    await abrir('/consulta?obligacion=99')
    expect(await screen.findByText('No se pudo cargar la obligación. Obligación no encontrada.')).toBeInTheDocument()
  })
})

describe('reportes complementarios en el backend simulado (RF33)', () => {
  test('tipos con sus filas, generar y descargar cumplen el contrato', async () => {
    await comoAnalista()
    const tipos = await llamar('get', '/reportes-complementarios/tipos/')
    expectCumpleContrato('get', '/reportes-complementarios/tipos/', 200, tipos.data)
    expect(tipos.data.corte_id).toBe(2)
    expect(Object.fromEntries(tipos.data.tipos.map((t) => [t.tipo, t.filas]))).toEqual({
      RESUMEN_CARTERA: 4, INCONSISTENCIAS: 0, OBLIGACIONES_EN_MORA: 7, DEUDORES_ALTO_RIESGO: 3, AVISOS_PREVIOS: 9, REVISION_JURIDICA: 2,
    })
    const cuerpo = { tipo: 'OBLIGACIONES_EN_MORA', formato: 'PDF', corte_id: 2 }
    expectPeticionCumpleContrato('post', '/reportes-complementarios/', cuerpo)
    const creado = await llamar('post', '/reportes-complementarios/', { data: cuerpo })
    expect(creado.status).toBe(201)
    expectCumpleContrato('post', '/reportes-complementarios/', 201, creado.data)
    expect(creado.data).toMatchObject({ nombre: 'Obligaciones en mora', filas: 7, fecha_corte: '2026-09-30', generado_por: 'Juan Pérez' })
    const pdf = await llamar('get', `/reportes-complementarios/${creado.data.id}/descarga/`, { responseType: 'arraybuffer' })
    expect(pdf.headers['content-disposition']).toBe('attachment; filename="obligaciones_en_mora_20260930.pdf"')
    expect(new TextDecoder().decode(new Uint8Array(pdf.data).slice(0, 8))).toBe('%PDF-1.4')
    const lista = await llamar('get', '/reportes-complementarios/')
    expectCumpleContrato('get', '/reportes-complementarios/', 200, lista.data)
    expect(lista.data[0].id).toBe(creado.data.id)
  })

  test('400 por campo y 404 si el corte no existe', async () => {
    await comoAnalista()
    const malo = await llamar('post', '/reportes-complementarios/', { data: { tipo: 'OTRO', formato: 'DOC' } })
    expect(malo.status).toBe(400)
    expectCumpleContrato('post', '/reportes-complementarios/', 400, malo.data)
    expect(malo.data).toEqual({ tipo: ['Elige un tipo de reporte.'], formato: ['Elige Excel o PDF.'] })
    const sinCorte = await llamar('post', '/reportes-complementarios/', { data: { tipo: 'RESUMEN_CARTERA', formato: 'XLSX', corte_id: 99 } })
    expect(sinCorte.status).toBe(404)
    expectCumpleContrato('post', '/reportes-complementarios/', 404, sinCorte.data)
    expect((await llamar('get', '/reportes-complementarios/tipos/?corte_id=99')).status).toBe(404)
  })

  test('el servicio genera, descarga con el nombre del servidor y lista lo generado', async () => {
    await comoAnalista()
    expect((await getReportTypes(1)).fechaCorte).toBe('2026-08-31')
    const { reporte, nombre } = await generateReport({ tipo: 'RESUMEN_CARTERA', formato: 'XLSX', corteId: 1 })
    expect(nombre).toBe('resumen_cartera_20260831.xlsx')
    expect(reporte).toMatchObject({ tipo: 'RESUMEN_CARTERA', fechaCorte: '2026-08-31', formato: 'XLSX' })
    expect((await listReports()).map((r) => r.nombre)).toEqual(['Resumen de cartera', 'Resumen de cartera', 'Obligaciones en mora'])
    expect(crear).toHaveBeenCalledWith(expect.any(Blob))
  })
})

describe('pantalla 17 · Reportes Complementarios', () => {
  const abrir = async () => {
    await renderConSesion('/reportes-complementarios', ...ANALISTA)
    await screen.findByRole('heading', { name: 'Reportes Complementarios', level: 1 })
    return screen.findByRole('group', { name: 'Tipo de reporte' })
  }

  test('elige tipo, corte y formato, genera, descarga y lo suma al historial', async () => {
    const tipos = await abrir()
    expect(within(tipos).getAllByRole('radio')).toHaveLength(6)
    expect(within(tipos).getByRole('radio', { name: /Resumen de cartera/ })).toBeChecked()
    expect(within(tipos).getByRole('radio', { name: /Obligaciones en mora/ }).closest('label')).toHaveTextContent('7 filas')
    await userEvent.click(within(tipos).getByRole('radio', { name: /Deudores de alto riesgo/ }))
    await userEvent.click(screen.getByRole('button', { name: 'PDF' }))
    expect(screen.getByRole('button', { name: 'PDF' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Generar y descargar' }))
    expect(await screen.findByText('«Deudores de alto riesgo» generado en PDF con 3 filas: deudores_alto_riesgo_20260930.pdf.')).toBeInTheDocument()
    const historial = screen.getByRole('table', { name: 'Reportes generados' })
    expect(within(historial).getAllByRole('row')[1]).toHaveTextContent('Juan PérezDeudores de alto riesgo30/09/2026PDF3')
  })

  test('cambiar el corte recalcula las filas; descargar uno del historial', async () => {
    await abrir()
    await userEvent.selectOptions(screen.getByLabelText('Fecha de corte'), '1')
    await waitFor(() => expect(screen.getByLabelText('Fecha de corte')).toHaveValue('1'))
    await userEvent.click(within(screen.getByRole('table', { name: 'Reportes generados' })).getByRole('button', { name: 'Descargar Obligaciones en mora del corte 31/08/2026' }))
    expect(await screen.findByText('Descarga iniciada: obligaciones_en_mora_20260831.xlsx.')).toBeInTheDocument()
  })

  test('si falla la carga, muestra el error y deja reintentar', async () => {
    server.use(http.get(`${API_URL}/reportes-complementarios/tipos/`, () => HttpResponse.json({ detail: 'Error del servidor.' }, { status: 500 }), { once: true }))
    await renderConSesion('/reportes-complementarios', ...ANALISTA)
    expect(await screen.findByText(/No se pudieron cargar los reportes/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('group', { name: 'Tipo de reporte' })).toBeInTheDocument()
  })
})
