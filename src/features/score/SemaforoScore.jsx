// Score de riesgo con su semáforo (RF40, RF42). No depende solo del color: lleva el número y el texto
// «Riesgo bajo / medio / alto» (CP-E-57); los tonos son los de `Badge`, ya revisados para contraste AA.
// Sin score (obligación cerrada, eliminada o corte sin calcular) muestra «Sin score».
import { cx } from '../../components/ui/cx'
import { formatearScore, SEMAFORO } from './semaforo'

const PUNTO = { ok: 'bg-bosque-d', aviso: 'bg-aviso', error: 'bg-error-d' }
const FONDO = { ok: 'bg-green-100 text-bosque-d', aviso: 'bg-aviso-claro text-aviso', error: 'bg-error-claro text-error-d' }

export default function SemaforoScore({ score, semaforo, className }) {
  const datos = SEMAFORO[semaforo]
  if (score === null || score === undefined || !datos) return <span className={cx('text-[13px] text-muted', className)}>Sin score</span>
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-[3px] text-xs font-semibold whitespace-nowrap', FONDO[datos.tono], className)}>
      <span aria-hidden="true" className={cx('size-2 rounded-full', PUNTO[datos.tono])} />
      <span className="font-mono tabular-nums">{formatearScore(score)}</span>
      <span>· {datos.texto}</span>
    </span>
  )
}
