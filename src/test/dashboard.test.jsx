// Iteración 3 · RF38 y RF39 (contrato 0.11, mockups de la Iteración 3, pantalla 20): dashboard de cartera por
// estado, edad de mora, evolución mensual y ranking de deudores, filtrable por fechas y por rango de mora.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { login } from '../features/auth/authService'
import { getDashboard } from '../features/dashboard/dashboardService'
import { api } from '../lib/api'
import { API_URL } from '../lib/config'
import { server } from '../mocks/server'
import { expectCumpleContrato } from './contrato'
import { renderConSesion } from './renderApp'

const ANALISTA = ['jperez@example.com', 'Analista123']
const llamar = (url) => api.get(url, { validateStatus: () => true })

describe('dashboard en el backend simulado', () => {
  test('GET /dashboard/ cumple el contrato con los indicadores del corte 30/09', async () => {
    await login(...ANALISTA)
    const res = await llamar('/dashboard/')
    expect(res.status).toBe(200)
    expectCumpleContrato('get', '/dashboard/', 200, res.data)
    expect(res.data).toMatchObject({ fecha_corte: '2026-09-30', desde: '2026-01-31', hasta: '2026-09-30', rango_mora: 'todas', orden: 'monto' })
    expect(res.data.cortes).toHaveLength(9)
    expect(res.data.indicadores.obligaciones).toBe(11)
    expect(res.data.cortes[0]).toEqual({ corte_id: 1, fecha_corte: '2026-01-31' })
    // Como el backend: solo los estados con obligaciones.
    expect(res.data.por_estado.map((e) => [e.estado, e.label, e.cantidad])).toEqual([
      ['01', 'Vigente', 7],
      ['03', 'Dudoso recaudo', 1],
      ['06', 'Castigada', 1],
      ['02', 'Saldada', 2],
    ])
    expect(Object.keys(res.data.por_edad_mora[0])).toEqual(['tramo', 'cantidad', 'valor_mora'])
    expect(res.data.por_edad_mora.reduce((s, t) => s + t.cantidad, 0)).toBe(11)
    expect(res.data.ranking.map((d) => d.nombre_deudor).slice(0, 3)).toEqual(['Hotel Mirador Cúcuta', 'Transportes Catatumbo S.A.S.', 'Diana Patricia Niño'])
  })

  test('filtra por rango de mora y ordena el ranking por días; 400 con un rango que no existe', async () => {
    await login(...ANALISTA)
    const alDia = await getDashboard({ rangoMora: 'al_dia' })
    expect(alDia.indicadores).toMatchObject({ obligaciones: 4, valorMora: 0, porcentajeMora: 0 })
    expect(alDia.ranking).toEqual([])
    const porDias = await getDashboard({ orden: 'dias', desde: '2026-06-30', hasta: '2026-08-31' })
    expect(porDias.ranking[0]).toMatchObject({ nombreTitular: 'Transportes Catatumbo S.A.S.', diasMora: 240 })
    expect(porDias.evolucion.map((p) => p.fechaCorte)).toEqual(['2026-06-30', '2026-07-31', '2026-08-31'])
    const malo = await llamar('/dashboard/?rango_mora=mucho')
    expect(malo.status).toBe(400)
    expectCumpleContrato('get', '/dashboard/', 400, malo.data)
  })

  test('el Administrador recibe 403', async () => {
    await login('rmartinez@example.com', 'Admin12345')
    expect((await llamar('/dashboard/')).status).toBe(403)
  })
})

describe('pantalla 20 · Dashboard de Cartera', () => {
  const abrir = async () => {
    await renderConSesion('/dashboard', ...ANALISTA)
    await screen.findByRole('heading', { name: 'Dashboard de Cartera', level: 1 })
    return screen.findByRole('list', { name: 'Indicadores de la cartera' })
  }

  test('indicadores, distribuciones, evolución y ranking', async () => {
    const kpis = await abrir()
    expect(within(kpis).getAllByRole('listitem')[0]).toHaveTextContent('11ObligacionesCorte 30/09/2026')
    expect(within(kpis).getAllByRole('listitem')[3]).toHaveTextContent('Cartera en mora')
    const estados = screen.getByRole('list', { name: 'Obligaciones por estado' })
    expect(within(estados).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '01 · Vigente7',
      '03 · Dudoso recaudo1',
      '06 · Castigada1',
      '02 · Saldada2',
    ])
    expect(within(screen.getByRole('list', { name: 'Obligaciones por edad de mora' })).getAllByRole('listitem')[0]).toHaveTextContent('Al día4')
    expect(screen.getByRole('img', { name: 'Evolución mensual de la mora total' })).toBeInTheDocument()
    expect(within(screen.getByRole('table', { name: 'Evolución mensual de la mora total' })).getAllByRole('row')).toHaveLength(10)
    const ranking = screen.getByRole('list', { name: 'Ranking de deudores en mora' })
    expect(within(ranking).getAllByRole('listitem')[0]).toHaveTextContent('1Hotel Mirador Cúcuta1 obligación$1.620.000156 días')
  })

  test('cambiar el rango de mora y el orden del ranking vuelve a consultar', async () => {
    await abrir()
    await userEvent.selectOptions(screen.getByLabelText('Rango de mora'), '90-179')
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Indicadores de la cartera' })).getAllByRole('listitem')[0]).toHaveTextContent('2Obligaciones'))
    await userEvent.click(screen.getByRole('button', { name: 'Por días' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Por días' })).toHaveAttribute('aria-pressed', 'true'))
    expect(within(screen.getByRole('list', { name: 'Ranking de deudores en mora' })).getAllByRole('listitem')[0]).toHaveTextContent('Hotel Mirador Cúcuta')
    await userEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    await waitFor(() => expect(screen.getByLabelText('Rango de mora')).toHaveValue('todas'))
  })

  test('si falla, muestra el error y deja reintentar', async () => {
    server.use(http.get(`${API_URL}/dashboard/`, () => HttpResponse.json({ detail: 'Error del servidor.' }, { status: 500 }), { once: true }))
    await renderConSesion('/dashboard', ...ANALISTA)
    expect(await screen.findByText(/No se pudo cargar el dashboard/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('list', { name: 'Indicadores de la cartera' })).toBeInTheDocument()
  })
})
