// Indicador fijo (número grande y su etiqueta), como `kpiS` de los mockups de la Iteración 3. Va dentro de
// `KpiGrid`, que es una lista: cada indicador es un elemento.
import { cx } from './cx'

export function KpiGrid({ label, columnas = 4, children }) {
  const cols = { 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' }[columnas] ?? 'sm:grid-cols-2 lg:grid-cols-4'
  return (
    <ul aria-label={label} className={cx('mb-5 grid grid-cols-1 gap-3', cols)}>
      {children}
    </ul>
  )
}

export default function Kpi({ valor, etiqueta, nota }) {
  return (
    <li className="flex flex-col gap-0.5 rounded-xl border border-line bg-white px-4 py-3.5">
      <span className="font-hd text-[26px] leading-tight font-bold">{valor}</span>
      <span className="text-xs font-semibold text-muted">{etiqueta}</span>
      {nota && <span className="text-xs text-muted">{nota}</span>}
    </li>
  )
}
