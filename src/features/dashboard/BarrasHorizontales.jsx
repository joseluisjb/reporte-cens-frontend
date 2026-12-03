// Barras horizontales del dashboard (RF38): una fila por categoría con su barra y su valor, como `hbars` del
// mockup de la Iteración 3. Versión base de Johan; Angel la completa (tarea 146: colores por estado, tooltip y
// detalle). Es una lista: el lector de pantalla lee «etiqueta: valor» sin depender de la barra.
//   items: [{ clave, etiqueta, valor, color? }] · formato: (valor) => texto
import { cx } from '../../components/ui/cx'

export default function BarrasHorizontales({ items, formato = String, label }) {
  const maximo = Math.max(1, ...items.map((i) => i.valor))
  return (
    <ul aria-label={label} className="flex flex-col gap-2">
      {items.map((i) => (
        <li key={i.clave} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-[13px]" title={`${i.etiqueta}: ${formato(i.valor)}`}>
          <span className="truncate">{i.etiqueta}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
            <span className={cx('block h-full rounded-full', i.color ?? 'bg-bosque-d')} style={{ width: `${i.valor ? Math.max(2, (i.valor / maximo) * 100) : 0}%` }} />
          </span>
          <span className="text-right font-semibold tabular-nums">{formato(i.valor)}</span>
        </li>
      ))}
    </ul>
  )
}
