// Dashboard de Cartera (pantalla 20 de los mockups de la Iteración 3, RF38 y RF39), solo Analista. Indicadores del
// último corte (obligaciones, saldo, valor en mora y porcentaje en mora), distribución por estado y por tramos
// de edad de mora (Tabla 9), evolución mensual de la mora total y ranking de deudores en mora por monto o por
// días. Se filtra por rango de fechas (la evolución) y por rango de mora (lo demás).
import { useEffect, useId, useState } from 'react'
import { Alert, Badge, Button, Card, Kpi, KpiGrid, PageHeader, Select, Spinner } from '../../components/ui'
import { cx } from '../../components/ui/cx'
import { mensajeDeError } from '../../lib/api'
import { formatearCOP, formatearFechaISO, plural } from '../../lib/format'
import { usePageTitle } from '../../lib/usePageTitle'
import BarrasHorizontales from './BarrasHorizontales'
import { enMillones, getDashboard, RANGOS_MORA } from './dashboardService'
import MoraMensualChart from './MoraMensualChart'

// Color de cada estado (tokens estado-* de index.css, los mismos del panel).
const COLOR_ESTADO = { '01': 'bg-estado-01', '02': 'bg-estado-02', '03': 'bg-estado-03', '06': 'bg-estado-06', '07': 'bg-estado-07' }
const FILTROS_INICIALES = { desde: '', hasta: '', rangoMora: 'todas', orden: 'monto' }

export default function DashboardPage() {
  usePageTitle('Dashboard de Cartera')
  const [filtros, setFiltros] = useState(FILTROS_INICIALES)
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  // Cada consulta (filtros e intento) tiene su clave: mientras no llegue la suya, se siguen viendo los datos
  // anteriores marcados como ocupados.
  const clave = `${JSON.stringify(filtros)}#${intento}`
  const cargando = datos?.clave !== clave && !error

  useEffect(() => {
    let cancelado = false
    getDashboard(filtros).then(
      (d) => !cancelado && (setDatos({ ...d, clave }), setError('')),
      (err) => !cancelado && setError(mensajeDeError(err)),
    )
    return () => {
      cancelado = true
    }
  }, [filtros, clave])

  const cambiar = (cambios) => setFiltros((f) => ({ ...f, ...cambios }))

  return (
    <>
      <PageHeader title="Dashboard de Cartera" />
      {error && (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Alert>No se pudo cargar el dashboard. {error}</Alert>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setError('')
              setIntento((n) => n + 1)
            }}
          >
            Reintentar
          </Button>
        </div>
      )}
      {!datos && !error && (
        <div role="status" aria-label="Cargando el dashboard" className="flex justify-center p-12">
          <Spinner className="size-6" />
        </div>
      )}
      {datos && (
        <div aria-busy={cargando || undefined}>
          <Filtros datos={datos} filtros={filtros} onCambiar={cambiar} onLimpiar={() => setFiltros(FILTROS_INICIALES)} />
          <KpiGrid label="Indicadores de la cartera">
            <Kpi valor={datos.indicadores.obligaciones} etiqueta="Obligaciones" nota={datos.fechaCorte ? `Corte ${formatearFechaISO(datos.fechaCorte)}` : null} />
            <Kpi valor={enMillones(datos.indicadores.saldo)} etiqueta="Saldo de la cartera" nota={formatearCOP(datos.indicadores.saldo)} />
            <Kpi valor={enMillones(datos.indicadores.valorMora)} etiqueta="Valor en mora" nota={formatearCOP(datos.indicadores.valorMora)} />
            <Kpi valor={`${datos.indicadores.porcentajeMora.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`} etiqueta="Cartera en mora" nota="Valor en mora sobre el saldo" />
          </KpiGrid>
          <div className="mb-5 grid gap-5 lg:grid-cols-2">
            <Tarjeta titulo="Obligaciones por estado" subtitulo="Número de obligaciones en cada estado">
              <BarrasHorizontales
                label="Obligaciones por estado"
                items={datos.porEstado.map((e) => ({ clave: e.codigo, etiqueta: `${e.codigo} · ${e.descripcion}`, valor: e.cantidad, color: COLOR_ESTADO[e.codigo] }))}
              />
            </Tarjeta>
            <Tarjeta titulo="Obligaciones por edad de mora" subtitulo="Tramos de la tabla de edades de mora de TransUnion">
              <BarrasHorizontales label="Obligaciones por edad de mora" items={datos.porEdadMora.map((t) => ({ clave: t.tramo, etiqueta: t.etiqueta, valor: t.cantidad }))} />
            </Tarjeta>
          </div>
          <Evolucion datos={datos} />
          <Ranking datos={datos} orden={filtros.orden} onOrden={(orden) => cambiar({ orden })} />
        </div>
      )}
    </>
  )
}

function Filtros({ datos, filtros, onCambiar, onLimpiar }) {
  return (
    <Card as="section" aria-label="Filtros" className="mb-5 p-5">
      <div className="flex flex-wrap items-end gap-4">
        <Select label="Desde el corte" className="w-44" value={filtros.desde || datos.desde} onChange={(e) => onCambiar({ desde: e.target.value })}>
          {datos.cortes.map((c) => (
            <option key={c} value={c}>
              {formatearFechaISO(c)}
            </option>
          ))}
        </Select>
        <Select label="Hasta el corte" className="w-44" value={filtros.hasta || datos.hasta} onChange={(e) => onCambiar({ hasta: e.target.value })}>
          {datos.cortes.map((c) => (
            <option key={c} value={c}>
              {formatearFechaISO(c)}
            </option>
          ))}
        </Select>
        <Select label="Rango de mora" className="w-56" value={filtros.rangoMora} onChange={(e) => onCambiar({ rangoMora: e.target.value })}>
          {RANGOS_MORA.map(([valor, texto]) => (
            <option key={valor} value={valor}>
              {texto}
            </option>
          ))}
        </Select>
        <Button variant="ghost" onClick={onLimpiar}>
          Limpiar filtros
        </Button>
      </div>
      <p className="mt-3 text-xs text-muted">
        El rango de fechas aplica a la evolución mensual. El rango de mora aplica a los indicadores, las distribuciones y el ranking del corte{' '}
        {datos.fechaCorte ? formatearFechaISO(datos.fechaCorte) : ''}.
      </p>
    </Card>
  )
}

function Tarjeta({ titulo, subtitulo, accion, children, className }) {
  const id = useId()
  return (
    <Card as="section" aria-labelledby={id} className={cx('p-5', className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={id} className="font-semibold">
            {titulo}
          </h2>
          {subtitulo && <p className="text-xs text-muted">{subtitulo}</p>}
        </div>
        {accion}
      </div>
      {children}
    </Card>
  )
}

function Evolucion({ datos }) {
  const puntos = datos.evolucion
  const primero = puntos[0]
  const ultimo = puntos.at(-1)
  const variacion = puntos.length > 1 ? ((ultimo.valorMora - primero.valorMora) / Math.max(1, primero.valorMora)) * 100 : null
  return (
    <Tarjeta
      className="mb-5"
      titulo="Evolución mensual de la mora total"
      subtitulo={datos.desde && datos.hasta ? `${formatearFechaISO(datos.desde)} a ${formatearFechaISO(datos.hasta)} · pasa el cursor sobre un mes para ver el detalle` : null}
      accion={variacion !== null && <Badge tone={variacion > 0 ? 'error' : 'ok'}>{`${variacion > 0 ? '+' : ''}${Math.round(variacion)} % en el periodo`}</Badge>}
    >
      <MoraMensualChart puntos={puntos} label="Evolución mensual de la mora total" />
    </Tarjeta>
  )
}

function Ranking({ datos, orden, onOrden }) {
  const porMonto = orden === 'monto'
  const maximo = Math.max(1, ...datos.ranking.map((d) => (porMonto ? d.valorMora : d.diasMora)))
  const pildora = (valor, texto) => (
    <button
      type="button"
      aria-pressed={orden === valor}
      onClick={() => onOrden(valor)}
      className={cx(
        'cursor-pointer rounded-full border px-3.5 py-1.5 text-[13px] font-semibold',
        orden === valor ? 'border-bosque bg-green-50 text-bosque-d' : 'border-line bg-white text-slate-700 hover:bg-slate-50',
      )}
    >
      {texto}
    </button>
  )
  return (
    <Tarjeta
      titulo="Ranking de deudores en mora"
      subtitulo={datos.fechaCorte ? `Los 8 primeros del corte ${formatearFechaISO(datos.fechaCorte)}` : null}
      accion={
        <div role="group" aria-label="Ordenar ranking" className="flex gap-2">
          {pildora('monto', 'Por monto')}
          {pildora('dias', 'Por días')}
        </div>
      }
    >
      {datos.ranking.length === 0 ? (
        <p className="text-sm text-muted">Ningún deudor en mora con este filtro.</p>
      ) : (
        <ol aria-label="Ranking de deudores en mora" className="flex flex-col gap-2.5">
          {datos.ranking.map((d, i) => {
            const valor = porMonto ? d.valorMora : d.diasMora
            return (
              <li key={`${d.nombreTitular}-${d.identificacion}`} className="grid grid-cols-[1.5rem_minmax(0,14rem)_1fr_auto] items-center gap-3 text-[13px]">
                <span className="text-right text-muted">{i + 1}</span>
                <span>
                  {d.nombreTitular}
                  <span className="block text-xs text-muted">{plural(d.obligaciones, 'obligación', 'obligaciones')}</span>
                </span>
                <span className="h-2.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                  <span className="block h-full rounded-full bg-error-d" style={{ width: `${Math.max(2, (valor / maximo) * 100)}%` }} />
                </span>
                <span className="text-right whitespace-nowrap">
                  <b>{porMonto ? formatearCOP(d.valorMora) : plural(d.diasMora, 'día', 'días')}</b>
                  <span className="block text-xs text-muted">{porMonto ? plural(d.diasMora, 'día', 'días') : formatearCOP(d.valorMora)}</span>
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </Tarjeta>
  )
}
