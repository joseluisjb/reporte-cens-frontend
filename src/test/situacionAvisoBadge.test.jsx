import { render, screen } from '@testing-library/react'
import SituacionAvisoBadge from '../features/notices/SituacionAvisoBadge'
import { expectAccesible } from './axe'

describe('SituacionAvisoBadge (RF36)', () => {
  test.each([
    ['A_TIEMPO', 'A tiempo', 'bg-green-100', 'text-bosque-d'],
    ['FUERA_DE_PLAZO', 'Fuera de plazo', 'bg-aviso-claro', 'text-aviso'],
    ['REBOTADO', 'Rebotado', 'bg-error-claro', 'text-error-d'],
    ['SIN_AVISO', 'Sin aviso', 'bg-error-claro', 'text-error-d'],
  ])('muestra «%s» como «%s» con su tono e icono accesible', async (situacion, texto, fondo, colorTexto) => {
    const { container } = render(<SituacionAvisoBadge situacion={situacion} />)
    const badge = screen.getByText(texto).closest('span.rounded-full')
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveClass(fondo, colorTexto)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    await expectAccesible(container)
  })

  test('no muestra nada cuando la situación es desconocida o nula', () => {
    const { container: c1 } = render(<SituacionAvisoBadge situacion="DESCONOCIDA" />)
    expect(c1).toBeEmptyDOMElement()

    const { container: c2 } = render(<SituacionAvisoBadge situacion={null} />)
    expect(c2).toBeEmptyDOMElement()
  })
})
