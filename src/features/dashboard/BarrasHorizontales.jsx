// Barras horizontales del dashboard (RF38): una fila por categoría con su barra, su tooltip «etiqueta: valor»,
// su valor numérico y la tabla accesible «Ver los datos en tabla». Es una lista: el lector de pantalla lee
// «etiqueta: valor» sin depender de la barra.
//   items: [{ clave, etiqueta, valor, color? }] · formato: (valor) => texto
// El color lo pasa quien la usa (p. ej. bg-estado-01 en la gráfica por estado): la clave no basta, porque los
// tramos de edad de mora también se llaman 01, 02, 03 y no son estados.
import { cx } from '../../components/ui/cx'

export default function BarrasHorizontales({ items = [], formato = String, label }) {
  if (!items.length) {
    return <p className="text-sm text-muted">No hay datos para mostrar.</p>
  }

  const maximo = Math.max(1, ...items.map((i) => i.valor))

  return (
    <>
      <ul aria-label={label} className="flex flex-col gap-2.5">
        {items.map((i) => {
          const textoValor = formato(i.valor)
          const color = i.color ?? 'bg-bosque-d'
          const porcentaje = i.valor > 0 ? Math.max(2, (i.valor / maximo) * 100) : 0
          return (
            <li
              key={i.clave}
              className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-[13px]"
              title={`${i.etiqueta}: ${textoValor}`}
            >
              <span className="truncate">{i.etiqueta}</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                {i.valor > 0 && (
                  <span
                    className={cx('block h-full rounded-full transition-all', color)}
                    style={{ width: `${porcentaje}%` }}
                  />
                )}
              </span>
              <span className="text-right font-semibold tabular-nums">{textoValor}</span>
            </li>
          )
        })}
      </ul>
      <details className="mt-3 text-[13px]">
        <summary className="cursor-pointer font-semibold text-bosque-d">Ver los datos en tabla</summary>
        <div className="mt-2 overflow-auto">
          <table className="w-full text-[13px]">
            <caption className="sr-only">{label}</caption>
            <thead>
              <tr className="text-left text-muted">
                <th scope="col" className="px-2 py-1.5">Categoría</th>
                <th scope="col" className="px-2 py-1.5 text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.clave} className="border-t border-slate-100">
                  <td className="px-2 py-1.5">{i.etiqueta}</td>
                  <td className="px-2 py-1.5 text-right font-semibold tabular-nums">{formato(i.valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  )
}
