// Gráfica de línea de la evolución mensual de la mora total (RF38), en SVG propio, como `lineChart` del mockup de
// la Iteración 3. Cada punto lleva su título (se ve al pasar el cursor) y la misma información va en la tabla
// «Ver los datos en tabla» para quien no ve la gráfica.
//   puntos: [{ fechaCorte, valorMora, saldo, obligaciones }]
import { formatearCOP, formatearFechaISO, plural } from '../../lib/format'
import { enMillones } from './dashboardService'

const ANCHO = 760
const ALTO = 250
const MARGEN = { izq: 66, der: 24, arriba: 18, abajo: 34 }
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const mesCorto = (iso) => `${MESES[Number(iso.slice(5, 7)) - 1]} ${iso.slice(2, 4)}`

export default function MoraMensualChart({ puntos, label }) {
  const n = puntos.length
  if (!n) return <p className="text-sm text-muted">No hay cortes en el rango elegido.</p>
  const maximo = Math.max(1, ...puntos.map((p) => p.valorMora)) * 1.15
  const x = (i) => MARGEN.izq + (n === 1 ? (ANCHO - MARGEN.izq - MARGEN.der) / 2 : (i * (ANCHO - MARGEN.izq - MARGEN.der)) / (n - 1))
  const y = (v) => MARGEN.arriba + (ALTO - MARGEN.arriba - MARGEN.abajo) * (1 - v / maximo)
  const linea = puntos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.valorMora).toFixed(1)}`).join(' ')
  const area = `${linea} L${x(n - 1).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z`
  const ultimo = puntos[n - 1]
  return (
    <>
      <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} role="img" aria-label={label} className="h-auto max-h-72 w-full">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={MARGEN.izq} x2={ANCHO - MARGEN.der} y1={y(maximo * f)} y2={y(maximo * f)} className="stroke-slate-200" />
            <text x={MARGEN.izq - 8} y={y(maximo * f) + 4} textAnchor="end" className="fill-slate-500 text-[11px]">
              {enMillones(maximo * f)}
            </text>
          </g>
        ))}
        <path d={area} className="fill-bosque/10" />
        <path d={linea} className="fill-none stroke-bosque-d" strokeWidth="2.5" />
        {puntos.map((p, i) => (
          <g key={p.fechaCorte}>
            <text x={x(i)} y={ALTO - 10} textAnchor="middle" className="fill-slate-500 text-[11px]">
              {mesCorto(p.fechaCorte)}
            </text>
            <circle cx={x(i)} cy={y(p.valorMora)} r="4.5" className="fill-white stroke-bosque-d" strokeWidth="2">
              <title>{`${formatearFechaISO(p.fechaCorte)}: ${formatearCOP(p.valorMora)} en mora · ${plural(p.obligaciones, 'obligación', 'obligaciones')}`}</title>
            </circle>
          </g>
        ))}
        <text x={x(n - 1) - 8} y={y(ultimo.valorMora) - 12} textAnchor="end" className="fill-slate-700 text-[12px] font-semibold">
          {formatearCOP(ultimo.valorMora)}
        </text>
      </svg>
      <details className="mt-2 text-[13px]">
        <summary className="cursor-pointer font-semibold text-bosque-d">Ver los datos en tabla</summary>
        <div className="mt-2 overflow-auto">
          <table className="w-full text-[13px]">
            <caption className="sr-only">{label}</caption>
            <thead>
              <tr className="text-left text-muted">
                <th scope="col" className="px-2 py-1.5">Corte</th>
                <th scope="col" className="px-2 py-1.5">Valor en mora</th>
                <th scope="col" className="px-2 py-1.5">Saldo</th>
                <th scope="col" className="px-2 py-1.5">Obligaciones</th>
              </tr>
            </thead>
            <tbody>
              {puntos.map((p) => (
                <tr key={p.fechaCorte} className="border-t border-slate-100">
                  <td className="px-2 py-1.5">{formatearFechaISO(p.fechaCorte)}</td>
                  <td className="px-2 py-1.5">{formatearCOP(p.valorMora)}</td>
                  <td className="px-2 py-1.5">{formatearCOP(p.saldo)}</td>
                  <td className="px-2 py-1.5">{p.obligaciones}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  )
}
