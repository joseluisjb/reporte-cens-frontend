import { render, screen } from '@testing-library/react'
import ScoreBar from '../features/score/ScoreBar'
import { expectAccesible } from './axe'

describe('ScoreBar (RF42)', () => {
  test.each([
    [85, 'ALTO', 'bg-error-d', 'text-error-d'],
    [51, 'MEDIO', 'bg-aviso', 'text-aviso'],
    [25, 'BAJO', 'bg-bosque-d', 'text-bosque-d'],
  ])('muestra el número %i, ancho proporcional y color para nivel %s', async (score, nivel, colorBarra, colorTexto) => {
    const { container } = render(<ScoreBar score={score} nivel={nivel} />)
    const numero = screen.getByText(String(score))
    expect(numero).toBeVisible()
    expect(numero).toHaveClass(colorTexto)

    const barra = container.querySelector('[aria-hidden="true"] > span')
    expect(barra).toHaveClass(colorBarra)
    expect(barra).toHaveStyle({ width: `${score}%` })

    await expectAccesible(container)
  })

  test('acota valores fuera de rango entre 0 y 100', () => {
    const { container: c0 } = render(<ScoreBar score={-10} nivel="BAJO" />)
    expect(screen.getByText('0')).toBeVisible()
    expect(c0.querySelector('[aria-hidden="true"] > span')).toBeNull()

    const { container: c100 } = render(<ScoreBar score={130} nivel="ALTO" />)
    expect(screen.getByText('100')).toBeVisible()
    expect(c100.querySelector('[aria-hidden="true"] > span')).toHaveStyle({ width: '100%' })
  })
})
