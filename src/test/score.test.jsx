// Iteración 3 · RF40, RF41 y RF42 (contrato 0.11, mockups de la Iteración 3, pantallas 21 y 22): score de riesgo
// por deudor con cuatro variables y umbral de alto riesgo, sus parámetros, y las tarjetas nuevas de los inicios.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { login } from '../features/auth/authService'
import { getScore, saveScoreParams, simulateScoreParams, validarParametros } from '../features/score/scoreService'
import { api } from '../lib/api'
import { expectCumpleContrato, expectPeticionCumpleContrato } from './contrato'
import { renderConSesion } from './renderApp'

const ANALISTA = ['jperez@example.com', 'Analista123']
const ADMIN = ['rmartinez@example.com', 'Admin12345']
const llamar = (metodo, url, datos) => api.request({ method: metodo, url, data: datos, validateStatus: () => true })
const PESOS = { veces_mora: 35, monto_promedio: 25, tendencia: 25, pagos_parciales: 15 }

describe('score por deudor en el backend simulado (RF40, RF41)', () => {
  test('GET /score/ cumple el contrato: 9 deudores, 3 en alto riesgo con el umbral 60', async () => {
    await login(...ANALISTA)
    const res = await llamar('get', '/score/')
    expect(res.status).toBe(200)
    expectCumpleContrato('get', '/score/', 200, res.data)
    expect(res.data).toMatchObject({ fecha_corte: '2026-09-30', nivel: null, umbral: 60, total: 9 })
    expect(res.data.resultados.map((d) => [d.nombre_deudor, d.score, d.nivel])).toEqual([
      ['Transportes Catatumbo S.A.S.', 85, 'ALTO'],
      ['Hotel Mirador Cúcuta', 82, 'ALTO'],
      ['Diana Patricia Niño', 75, 'ALTO'],
      ['Inversiones Pamplona S.A.S.', 51, 'MEDIO'],
      ['Centro Educativo Las Palmas', 46, 'MEDIO'],
      ['María Fernanda Ortiz', 43, 'MEDIO'],
      ['Carlos Andrés Rueda', 36, 'MEDIO'],
      ['Ferretería La Esquina', 25, 'BAJO'],
      ['Luis Fernando Cáceres', 24, 'BAJO'],
    ])
    expect(Object.keys(res.data.resultados[0].variables)).toEqual(['veces_en_mora', 'monto_promedio_adeudado', 'tendencia_cuotas', 'pagos_parciales'])
    const altos = (await llamar('get', '/score/?nivel=ALTO')).data
    expect(altos).toMatchObject({ nivel: 'ALTO', total: 3 })
    expect((await llamar('get', '/score/?nivel=OTRO')).status).toBe(400)
  })

  test('el Administrador lee los parámetros, simula y guarda; el Analista no puede guardarlos', async () => {
    await login(...ANALISTA)
    expect((await llamar('get', '/parametros/score/')).status).toBe(200)
    expect((await llamar('put', '/parametros/score/', { pesos: PESOS, umbral: 50 })).status).toBe(403)
    await login(...ADMIN)
    const cuerpo = { pesos: PESOS, umbral: 80 }
    expectPeticionCumpleContrato('post', '/parametros/score/simular/', cuerpo)
    const simulado = await llamar('post', '/parametros/score/simular/', cuerpo)
    expectCumpleContrato('post', '/parametros/score/simular/', 200, simulado.data)
    expect(simulado.data).toEqual({ alto_riesgo: 2, alto_riesgo_actual: 3 })
    const sinSuma = await llamar('put', '/parametros/score/', { pesos: { ...PESOS, tendencia: 30 }, umbral: 60 })
    expect(sinSuma.status).toBe(400)
    expectCumpleContrato('put', '/parametros/score/', 400, sinSuma.data)
    expect(sinSuma.data).toEqual({ pesos: { non_field_errors: ['Los cuatro pesos deben sumar 100.'] } })
    const guardado = await llamar('put', '/parametros/score/', { pesos: PESOS, umbral: 50 })
    expectCumpleContrato('put', '/parametros/score/', 200, guardado.data)
    expect(guardado.data).toMatchObject({ pesos: PESOS, umbral: 50, por_confirmar: false, actualizado_por: 'Rosa Martínez' })
    const historial = await llamar('get', '/parametros/score/historial/')
    expectCumpleContrato('get', '/parametros/score/historial/', 200, historial.data)
    expect(historial.data[0].detalle).toBe('Veces en mora 35 %, monto promedio 25 %, tendencia 25 %, pagos parciales 15 % · umbral 50')
  })

  test('el servicio traduce y valida; con umbral 50 quedan 4 en alto riesgo', async () => {
    await login(...ADMIN)
    await saveScoreParams({ pesos: { vecesEnMora: 35, montoPromedio: 25, tendencia: 25, pagosParciales: 15 }, umbral: '50' })
    expect(await simulateScoreParams({ pesos: { vecesEnMora: 35, montoPromedio: 25, tendencia: 25, pagosParciales: 15 }, umbral: 50 })).toEqual({ altoRiesgo: 4, altoRiesgoActual: 4 })
    await login(...ANALISTA)
    const score = await getScore()
    // Con umbral 50, «Medio» empieza en 25: la Ferretería (25) pasa a medio.
    expect(score.resumen).toEqual({ alto: 4, medio: 4, bajo: 1 })
    expect(score.deudores[3]).toMatchObject({ nombreTitular: 'Inversiones Pamplona S.A.S.', nivel: 'ALTO', variables: { tendencia: -2 } })
    expect(validarParametros({ vecesEnMora: '40', montoPromedio: '25', tendencia: '25', pagosParciales: '15', umbral: '60' })).toEqual({ suma: 'Las ponderaciones deben sumar exactamente 100 %.' })
    expect(validarParametros({ vecesEnMora: '', montoPromedio: '25', tendencia: '25', pagosParciales: '15', umbral: '0' })).toMatchObject({ vecesEnMora: expect.any(String), umbral: 'El umbral debe estar entre 1 y 100.' })
  })
})

describe('pantalla 21 · Score de Riesgo', () => {
  test('alto riesgo en tarjetas, cómo se calcula, filtro por nivel y tabla', async () => {
    await renderConSesion('/score', ...ANALISTA)
    await screen.findByRole('heading', { name: 'Score de Riesgo de Incumplimiento', level: 1 })
    const alto = await screen.findByRole('list', { name: 'Deudores en alto riesgo' })
    const tarjetas = within(alto).getAllByRole('listitem')
    expect(tarjetas).toHaveLength(3)
    expect(tarjetas[0]).toHaveTextContent('Transportes Catatumbo S.A.S.')
    expect(tarjetas[0]).toHaveTextContent('Pesa más: Veces en mora')
    expect(within(tarjetas[0]).getByRole('link', { name: 'Buscar sus obligaciones' })).toHaveAttribute('href', '/consulta')
    expect(screen.getByText('Recalculado con el corte 30/09/2026')).toBeInTheDocument()
    const variables = within(screen.getByRole('list', { name: 'Variables del score' })).getAllByRole('listitem')
    expect(variables[0]).toHaveTextContent(/^35 %Veces en mora/)
    expect(variables[1]).toHaveTextContent(/^25 %Monto promedio adeudado/)
    expect(variables[2]).toHaveTextContent(/^25 %Tendencia de la mora/)
    expect(variables[3]).toHaveTextContent(/^15 %Pagos parciales/)
    const tabla = screen.getByRole('table', { name: 'Score de riesgo por deudor' })
    expect(within(tabla).getAllByRole('row')).toHaveLength(10)
    await userEvent.click(screen.getByRole('button', { name: 'Bajo (2)' }))
    expect(within(tabla).getAllByRole('row')).toHaveLength(3)
    expect(within(tabla).getAllByRole('row')[1]).toHaveTextContent('Ferretería La Esquina')
    expect(within(tabla).getAllByRole('row')[1]).toHaveTextContent('25Bajo0 de 12$1.450.000Estable0')
  })
})

describe('pantalla 22 · Parámetros del Score', () => {
  const abrir = async () => {
    await renderConSesion('/parametros-score', ...ADMIN)
    await screen.findByRole('heading', { name: 'Parámetros del Score de Riesgo', level: 1 })
    return screen.findByRole('form', { name: 'Parámetros del score' })
  }

  test('muestra la suma, la vista previa y el historial; no deja guardar si no suman 100', async () => {
    const form = await abrir()
    expect(within(form).getByText('Suma de las ponderaciones: 100 %')).toBeInTheDocument()
    expect(await within(form).findByText(/Con estos parámetros quedarían/)).toHaveTextContent('Con estos parámetros quedarían 3 deudores en alto riesgo (hoy hay 3).')
    expect(within(screen.getByRole('table', { name: 'Cambios anteriores de los parámetros del score' })).getAllByRole('row')).toHaveLength(2)
    const veces = within(form).getByLabelText('Veces en mora (%)')
    await userEvent.clear(veces)
    await userEvent.type(veces, '40')
    expect(within(form).getByText('Suma de las ponderaciones: 105 %')).toBeInTheDocument()
    expect(within(form).getByText('Ajusta las ponderaciones para que sumen 100 % y el umbral entre 1 y 100.')).toBeInTheDocument()
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar parámetros' }))
    expect(await within(form).findByRole('alert')).toHaveTextContent('Las ponderaciones deben sumar exactamente 100 %.')
    await userEvent.click(within(form).getByRole('button', { name: 'Restaurar valores iniciales' }))
    expect(veces).toHaveValue(35)
  })

  test('guardar un umbral nuevo lo avisa y suma el cambio al historial', async () => {
    const form = await abrir()
    const umbral = within(form).getByLabelText('Score mínimo (1 a 100)')
    await userEvent.clear(umbral)
    await userEvent.type(umbral, '50')
    await waitFor(() => expect(within(form).getByText(/Con estos parámetros quedarían/)).toHaveTextContent('quedarían 4 deudores en alto riesgo (hoy hay 3)'))
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar parámetros' }))
    expect(await screen.findByText('Parámetros guardados: 4 deudores quedan en alto riesgo.')).toBeInTheDocument()
    await waitFor(() => expect(within(screen.getByRole('table', { name: 'Cambios anteriores de los parámetros del score' })).getAllByRole('row')).toHaveLength(3))
  })
})

describe('inicios de la Iteración 3', () => {
  test('el Analista ve avisos pendientes, deudores en alto riesgo y revisión jurídica', async () => {
    await renderConSesion('/panel', ...ANALISTA)
    expect(await screen.findByRole('link', { name: /Avisos previos pendientes para el corte 31\/10\/2026/ })).toHaveTextContent('1')
    expect(screen.getByRole('link', { name: /Deudores en alto riesgo/ })).toHaveAttribute('href', '/score')
    expect(screen.getByRole('link', { name: /Deudores en alto riesgo/ })).toHaveTextContent('3')
    expect(screen.getByRole('link', { name: /Obligaciones en revisión jurídica/ })).toHaveTextContent('2')
  })

  test('el Administrador ve conceptos activos, el umbral y la actividad reciente', async () => {
    await renderConSesion('/panel', ...ADMIN)
    await waitFor(() => expect(screen.getByRole('link', { name: /Conceptos de energía activos/ })).toHaveTextContent('3 3 grupos'))
    await waitFor(() => expect(screen.getByRole('link', { name: /Umbral de alto riesgo del score/ })).toHaveTextContent('60 de 100'))
    const actividad = await screen.findByRole('table', { name: 'Actividad reciente' })
    expect(within(actividad).getAllByRole('row').length).toBeGreaterThan(1)
    expect(screen.getByRole('link', { name: 'Ver auditoría completa' })).toHaveAttribute('href', '/auditoria')
  })
})
