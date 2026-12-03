// Iteración 3 · RF36, RF37 y revisión jurídica (contrato 0.11, mockups de la Iteración 3, pantallas 19 y 23;
// guía C-39: 20 días calendario, C-41: 18 meses y 8 años) y la retención en Generar Reporte.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { login } from '../features/auth/authService'
import { getLegalReview, saveLegalConcept } from '../features/legal-review/legalReviewService'
import { getNotices, sendNotice, sendPendingNotices } from '../features/notices/noticesService'
import { api } from '../lib/api'
import { API_URL } from '../lib/config'
import { db } from '../mocks/db'
import { server } from '../mocks/server'
import { expectCumpleContrato, expectPeticionCumpleContrato } from './contrato'
import { renderConSesion } from './renderApp'

const ANALISTA = ['jperez@example.com', 'Analista123']
const comoAnalista = () => login(...ANALISTA)
const llamar = (metodo, url, datos) => api.request({ method: metodo, url, data: datos, validateStatus: () => true })

describe('aviso previo en el backend simulado (RF36, RF37)', () => {
  test('próximo corte: 9 en mora, una sin aviso y una con el aviso fuera de plazo; cumple el contrato', async () => {
    await comoAnalista()
    const res = await llamar('get', '/avisos-previos/')
    expect(res.status).toBe(200)
    expectCumpleContrato('get', '/avisos-previos/', 200, res.data)
    expect(res.data).toMatchObject({ fecha_corte: '2026-10-31', proximo_corte: '2026-10-31', ultimo_corte: '2026-09-30', fecha_limite: '2026-10-11', plazo_dias: 20 })
    expect(res.data.resumen).toEqual({ en_mora: 9, a_tiempo: 7, fuera_de_plazo: 1, pendientes: 1, sin_aviso: 1 })
    const porNumero = Object.fromEntries(res.data.obligaciones.map((o) => [o.numero_obligacion, o]))
    expect(porNumero['2266-7745']).toMatchObject({ obligacion_id: null, ingresa_en_corte: true, situacion: 'SIN_AVISO', ultimo_aviso: null })
    expect(porNumero['2267-3361']).toMatchObject({ situacion: 'FUERA_DE_PLAZO', puede_reportar_desde: '2026-11-09' })
    expect(porNumero['2262-3318'].ultimo_aviso).toMatchObject({ medio: 'CARTA', estado: 'ENTREGADO', enviado_por: 'Diana Niño' })
  })

  test('último corte: todo a tiempo; fecha mal escrita da 400', async () => {
    await comoAnalista()
    expect((await getNotices('2026-09-30')).resumen).toEqual({ enMora: 7, aTiempo: 7, fueraDePlazo: 0, pendientes: 0, sinAviso: 0 })
    const malo = await llamar('get', '/avisos-previos/?fecha_corte=30-09-2026')
    expect(malo.status).toBe(400)
    expectCumpleContrato('get', '/avisos-previos/', 400, malo.data)
  })

  test('enviar por correo deja el aviso a tiempo; una carta pide fecha; SMS sin celular da 422', async () => {
    await comoAnalista()
    const cuerpo = { numero_obligacion: '2266-7745', medio: 'CORREO' }
    expectPeticionCumpleContrato('post', '/avisos-previos/', cuerpo)
    const res = await llamar('post', '/avisos-previos/', cuerpo)
    expect(res.status).toBe(201)
    expectCumpleContrato('post', '/avisos-previos/', 201, res.data)
    expect(res.data).toMatchObject({ obligacion_id: null, fecha: '2026-10-10', medio: 'CORREO', estado: 'ENVIADO', enviado_por: 'Juan Pérez', contacto: 'c•••••@example.com' })
    expect((await getNotices()).obligaciones.find((o) => o.numeroObligacion === '2266-7745').situacion).toBe('A_TIEMPO')

    const sinFecha = await llamar('post', '/avisos-previos/', { numero_obligacion: '2267-3361', medio: 'CARTA' })
    expect(sinFecha.status).toBe(400)
    expectCumpleContrato('post', '/avisos-previos/', 400, sinFecha.data)
    expect(sinFecha.data).toEqual({ fecha_entrega: ['Selecciona la fecha de entrega.'] })
    const sms = await llamar('post', '/avisos-previos/', { numero_obligacion: '2266-7745', medio: 'SMS' })
    expect(sms.status).toBe(422)
    expectCumpleContrato('post', '/avisos-previos/', 422, sms.data)
    await expect(sendNotice({ numeroObligacion: '2263-9004', medio: 'CORREO' })).rejects.toMatchObject({ status: 404 })
  })

  test('el envío en lote manda por correo los que no tienen aviso', async () => {
    await comoAnalista()
    expect(await sendPendingNotices('2026-10-31')).toEqual({ enviados: 1, numeros: ['2266-7745'] })
    expect((await getNotices()).resumen.sinAviso).toBe(0)
  })
})

describe('revisión jurídica en el backend simulado (guía C-41)', () => {
  test('las dos financiaciones del sistema comercial para el próximo corte y registrar su concepto', async () => {
    await comoAnalista()
    const res = await llamar('get', '/revision-juridica/')
    expectCumpleContrato('get', '/revision-juridica/', 200, res.data)
    expect(res.data).toMatchObject({ fecha_corte: '2026-09-30', proximo_corte: '2026-10-31', obligaciones: [], resumen: { pendientes: 2, autorizadas: 0, no_reportar: 0 } })
    expect(res.data.proximas.map((c) => [c.numero_obligacion, c.alerta])).toEqual([
      ['2238-1145', 'DATO_CADUCADO'],
      ['2239-5520', 'PRIMER_REPORTE_TARDIO'],
    ])
    const cuerpo = { decision: 'NO_REPORTAR', referencia: 'Memorando JUR-2026-114', fecha: '2026-10-05', observacion: '' }
    expectPeticionCumpleContrato('put', '/revision-juridica/{numero_obligacion}/', cuerpo)
    const guardado = await llamar('put', '/revision-juridica/2238-1145/', cuerpo)
    expect(guardado.status).toBe(200)
    expectCumpleContrato('put', '/revision-juridica/{numero_obligacion}/', 200, guardado.data)
    expect(guardado.data.concepto).toMatchObject({ decision: 'NO_REPORTAR', registrado_por: 'Juan Pérez' })
    expect((await getLegalReview()).resumen).toEqual({ pendientes: 1, autorizadas: 0, noReportar: 1 })
  })

  test('400 por campo y 404 si la obligación no tiene alerta', async () => {
    await comoAnalista()
    const malo = await llamar('put', '/revision-juridica/2239-5520/', { decision: 'TALVEZ', referencia: ' ', fecha: '' })
    expect(malo.status).toBe(400)
    expectCumpleContrato('put', '/revision-juridica/{numero_obligacion}/', 400, malo.data)
    expect(Object.keys(malo.data).sort()).toEqual(['decision', 'fecha', 'referencia'])
    await expect(saveLegalConcept('2257-4156', { decision: 'REPORTAR', referencia: 'X', fecha: '2026-10-01', observacion: '' })).rejects.toMatchObject({ status: 404 })
  })
})

describe('retención en Generar Reporte', () => {
  test('sin el aviso a tiempo, la obligación se avisa en las validaciones y no entra al archivo', async () => {
    db.avisosPrevios = db.avisosPrevios.filter((a) => a.numero !== '2261-8820')
    await comoAnalista()
    const v = await llamar('get', '/extracciones/2/validaciones/')
    expectCumpleContrato('get', '/extracciones/{id}/validaciones/', 200, v.data)
    const aviso = v.data.resultados.find((r) => r.regla === 'RETENCION_AVISO_PREVIO')
    expect(aviso).toMatchObject({ nivel: 'advertencia', detalle: '1 obligación en mora se retiene del archivo hasta tener el aviso con 20 días de antelación.' })
    expect(aviso.obligaciones.map((o) => o.numero_obligacion)).toEqual(['2261-8820'])
    expect(v.data.resultados.find((r) => r.regla === 'RETENCION_REVISION_JURIDICA').nivel).toBe('ok')
    await api.post('/extracciones/2/validar/')
    const archivo = (await api.post('/extracciones/2/archivo/')).data
    expect(archivo).toMatchObject({ n_registros: 10, n_retenidas: 1, n_excluidas: 1 })
  })
})

describe('pantalla 19 · Aviso Previo al Deudor', () => {
  const abrir = async () => {
    await renderConSesion('/avisos-previos', ...ANALISTA)
    await screen.findByRole('heading', { name: 'Aviso Previo al Deudor', level: 1 })
    return screen.findByRole('table', { name: 'Obligaciones en mora y su aviso previo' })
  }
  const filaDe = (tabla, numero) => within(tabla).getByText(numero).closest('tr')

  test('muestra el plazo, los indicadores y la situación de cada obligación', async () => {
    const tabla = await abrir()
    expect(screen.getByRole('note')).toHaveTextContent('enviado con 20 días calendario o más antes del corte')
    expect(screen.getByRole('note')).toHaveTextContent('Para el corte 31/10/2026 el aviso debe salir a más tardar el 11/10/2026.')
    expect(within(screen.getByRole('list', { name: 'Resumen de los avisos previos' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '9Obligaciones en mora',
      '7Con aviso a tiempo',
      '1Aviso fuera de plazo',
      '1Sin aviso o rebotado',
    ])
    expect(filaDe(tabla, '2266-7745')).toHaveTextContent('Ingresa en este corte')
    expect(filaDe(tabla, '2266-7745')).toHaveTextContent('Sin avisoSe retiene hasta enviar el aviso y cumplir 20 días')
    expect(filaDe(tabla, '2267-3361')).toHaveTextContent('Fuera de plazoEn negativo desde el 09/11/2026. En este corte se retiene')
    expect(filaDe(tabla, '2257-4156')).toHaveTextContent('A tiempoPuede reportarse en negativo')
    expect(within(filaDe(tabla, '2257-4156')).queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar avisos pendientes por correo (1)' })).toBeEnabled()
  })

  test('envía un aviso por correo desde el modal, con el mensaje, y la fila queda a tiempo', async () => {
    const tabla = await abrir()
    await userEvent.click(within(tabla).getByRole('button', { name: 'Enviar aviso a 2266-7745' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Enviar aviso previo' })
    expect(within(dialogo).getByRole('radio', { name: /Correo electrónico/ })).toBeChecked()
    expect(within(dialogo).getByLabelText('Mensaje del aviso')).toHaveTextContent('Señor(a) Colegio San Rafael:')
    expect(within(dialogo).getByLabelText('Mensaje del aviso')).toHaveTextContent('no antes de 20 días desde la entrega de este aviso')
    await userEvent.click(within(dialogo).getByRole('radio', { name: /Carta a la dirección/ }))
    expect(within(dialogo).getByLabelText('Fecha de entrega de la carta')).toBeInTheDocument()
    expect(within(dialogo).getByRole('button', { name: 'Registrar entrega' })).toBeInTheDocument()
    await userEvent.click(within(dialogo).getByRole('radio', { name: /Correo electrónico/ }))
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Enviar aviso' }))
    expect(await screen.findByText('Aviso enviado a Colegio San Rafael.')).toBeInTheDocument()
    await waitFor(() => expect(filaDe(screen.getByRole('table', { name: 'Obligaciones en mora y su aviso previo' }), '2266-7745')).toHaveTextContent('A tiempo'))
  })

  test('el SMS sin celular muestra el error en el modal; el último corte no deja enviar en lote', async () => {
    const tabla = await abrir()
    await userEvent.click(within(tabla).getByRole('button', { name: 'Enviar aviso a 2266-7745' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Enviar aviso previo' })
    await userEvent.click(within(dialogo).getByRole('radio', { name: /SMS/ }))
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Enviar aviso' }))
    expect(await within(dialogo).findByText('El titular no tiene celular registrado. Elige otro medio.')).toBeInTheDocument()
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
    await userEvent.click(screen.getByRole('button', { name: 'Último corte · 30/09/2026' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Último corte · 30/09/2026' })).toHaveAttribute('aria-pressed', 'true'))
    expect(screen.getByRole('button', { name: 'Enviar avisos pendientes por correo (0)' })).toBeDisabled()
  })

  test('envía en lote los pendientes', async () => {
    await abrir()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar avisos pendientes por correo (1)' }))
    expect(await screen.findByText('1 aviso enviado por correo para el corte 31/10/2026.')).toBeInTheDocument()
  })

  test('si falla la carga, muestra el error', async () => {
    server.use(http.get(`${API_URL}/avisos-previos/`, () => HttpResponse.json({ detail: 'Error del servidor.' }, { status: 500 })))
    await renderConSesion('/avisos-previos', ...ANALISTA)
    expect(await screen.findByText(/No se pudieron cargar los avisos previos/)).toBeInTheDocument()
  })
})

describe('pantalla 23 · Revisión Jurídica', () => {
  test('lista las alertas y registra un concepto que autoriza reportar', async () => {
    await renderConSesion('/revision-juridica', ...ANALISTA)
    await screen.findByRole('heading', { name: 'Revisión Jurídica', level: 1 })
    expect(await screen.findByText('Ninguna obligación tiene alerta jurídica en este corte.')).toBeInTheDocument()
    const proximas = screen.getByRole('table', { name: 'Detectadas en el sistema comercial para el corte 31/10/2026' })
    const fila = within(proximas).getByText('2239-5520').closest('tr')
    expect(fila).toHaveTextContent('Primer reporte negativo tardío')
    expect(fila).toHaveTextContent('Se retendrá al ingresar')
    await userEvent.click(within(fila).getByRole('button', { name: 'Registrar el concepto de 2239-5520' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Registrar concepto jurídico' })
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar concepto' }))
    expect(within(dialogo).getByText('Selecciona la decisión de jurídica.')).toBeInTheDocument()
    expect(within(dialogo).getByLabelText('Referencia del concepto')).toHaveAccessibleDescription('Ingresa la referencia del concepto de jurídica.')
    await userEvent.click(within(dialogo).getByRole('radio', { name: /Autorizado para reportar/ }))
    await userEvent.type(within(dialogo).getByLabelText('Referencia del concepto'), 'Memorando JUR-2026-120')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar concepto' }))
    expect(await screen.findByText('Concepto registrado: 2239-5520 vuelve a incluirse en el archivo.')).toBeInTheDocument()
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Resumen de la revisión jurídica' })).getAllByRole('listitem')[1]).toHaveTextContent('1Autorizadas para reportar'))
  })
})
