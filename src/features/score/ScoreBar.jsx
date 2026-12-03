// Barra del score de un deudor (0 a 100) con su número, como `scoreBar` del mockup de la Iteración 3. Versión base
// de Johan; Omar la completa (tarea 150). El número va siempre a la vista: no depende solo del color.
import { cx } from '../../components/ui/cx'

const COLOR = { ALTO: 'bg-error-d', MEDIO: 'bg-aviso', BAJO: 'bg-bosque-d' }

export default function ScoreBar({ score, nivel }) {
  return (
    <span className="flex min-w-32 items-center gap-2">
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        <span className={cx('block h-full rounded-full', COLOR[nivel] ?? 'bg-slate-400')} style={{ width: `${Math.max(0, Math.min(100, score))}%` }} />
      </span>
      <b className="w-7 text-right tabular-nums">{score}</b>
    </span>
  )
}
