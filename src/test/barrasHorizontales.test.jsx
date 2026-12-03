import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BarrasHorizontales from '../features/dashboard/BarrasHorizontales'
import { expectAccesible } from './axe'

const ITEMS = [
  { clave: '01', etiqueta: '01 · Vigente', valor: 10, color: 'bg-estado-01' },
  { clave: '03', etiqueta: '03 · Dudoso recaudo', valor: 5, color: 'bg-estado-03' },
  { clave: '07', etiqueta: '07 · Castigada recuperada', valor: 0, color: 'bg-estado-07' },
]

describe('BarrasHorizontales (RF38)', () => {
  test('muestra valores, etiquetas, tooltip y colores por estado', () => {
    const { container } = render(
      <BarrasHorizontales label="Obligaciones por estado" items={ITEMS} formato={(v) => `${v} oblig.`} />,
    )

    const lista = screen.getByRole('list', { name: 'Obligaciones por estado' })
    const filas = within(lista).getAllByRole('listitem')
    expect(filas).toHaveLength(3)

    expect(filas[0]).toHaveAttribute('title', '01 · Vigente: 10 oblig.')
    expect(filas[0]).toHaveTextContent('01 · Vigente')
    expect(filas[0]).toHaveTextContent('10 oblig.')

    expect(filas[1]).toHaveAttribute('title', '03 · Dudoso recaudo: 5 oblig.')
    expect(filas[2]).toHaveAttribute('title', '07 · Castigada recuperada: 0 oblig.')

    const rellenos = container.querySelectorAll('li span.rounded-full > span')
    expect(rellenos).toHaveLength(2)
    expect(rellenos[0]).toHaveClass('bg-estado-01')
    expect(rellenos[1]).toHaveClass('bg-estado-03')
  })

  test('el ancho de cada barra es proporcional al máximo y en 0 no dibuja barra', () => {
    render(<BarrasHorizontales label="Distribución" items={ITEMS} />)

    const filas = within(screen.getByRole('list', { name: 'Distribución' })).getAllByRole('listitem')
    const barraMax = filas[0].querySelector('[aria-hidden="true"] > span')
    const barraMitad = filas[1].querySelector('[aria-hidden="true"] > span')
    const barraCero = filas[2].querySelector('[aria-hidden="true"] > span')

    expect(barraMax).toHaveStyle({ width: '100%' })
    expect(barraMitad).toHaveStyle({ width: '50%' })
    expect(barraCero).toBeNull()
  })

  test('muestra la tabla accesible «Ver los datos en tabla» con todos los ítems', async () => {
    render(<BarrasHorizontales label="Obligaciones por estado" items={ITEMS} />)

    const resumen = screen.getByText('Ver los datos en tabla')
    await userEvent.click(resumen)

    const tabla = screen.getByRole('table', { name: 'Obligaciones por estado' })
    const filas = within(tabla).getAllByRole('row')
    expect(filas).toHaveLength(4)
    expect(filas[1]).toHaveTextContent('01 · Vigente10')
    expect(filas[3]).toHaveTextContent('07 · Castigada recuperada0')
  })

  test('sin color propio usa el color base aunque la clave coincida con un estado (tramos de edad de mora)', () => {
    const tramos = [{ clave: '01', etiqueta: '01 · Mora 30', valor: 4 }, { clave: '03', etiqueta: '03 · Mora 90', valor: 2 }]
    render(<BarrasHorizontales label="Obligaciones por edad de mora" items={tramos} />)

    const filas = within(screen.getByRole('list', { name: 'Obligaciones por edad de mora' })).getAllByRole('listitem')
    for (const fila of filas) {
      const barra = fila.querySelector('[aria-hidden="true"] > span')
      expect(barra).toHaveClass('bg-bosque-d')
      expect(barra.className).not.toMatch(/bg-estado-/)
    }
  })

  test('cumple accesibilidad axe', async () => {
    const { container } = render(<BarrasHorizontales label="Obligaciones por estado" items={ITEMS} />)
    await expectAccesible(container)
  })
})
