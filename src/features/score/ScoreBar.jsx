// Barra del score de un deudor (0 a 100) con su número, como `scoreBar` del mockup de la Iteración 3.
// Autor: Angel Jhoan Díaz Vanegas (tarea 150). El número va siempre a la vista con contraste AA:
// no depende solo del color.
import { cx } from '../../components/ui/cx'
import { formatearScore } from './scoreService'

const COLOR_BARRA = {
  ALTO: 'bg-error-d',
  MEDIO: 'bg-aviso',
  BAJO: 'bg-bosque-d',
}

const COLOR_TEXTO = {
  ALTO: 'text-error-d',
  MEDIO: 'text-aviso',
  BAJO: 'text-bosque-d',
}

export default function ScoreBar({ score, nivel }) {
  const valor = Math.max(0, Math.min(100, Number(score) || 0))
  return (
    <span className="flex min-w-32 items-center gap-2.5" title={`Score ${formatearScore(valor)} de 100`}>
      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
        {valor > 0 && (
          <span
            className={cx('block h-full rounded-full transition-all', COLOR_BARRA[nivel] ?? 'bg-slate-600')}
            style={{ width: `${valor}%` }}
          />
        )}
      </span>
      <b className={cx('min-w-7 text-right font-bold tabular-nums', COLOR_TEXTO[nivel] ?? 'text-ink')}>
        {formatearScore(valor)}
      </b>
    </span>
  )
}
