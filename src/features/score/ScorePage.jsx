// Score de Riesgo de Incumplimiento (pantalla 21 de los mockups de la Iteración 3, RF40 y RF41), solo Analista.
// Fórmula ponderada (no machine learning) por deudor sobre cuatro variables de los últimos 12 meses, recalculada
// con cada corte. Lista a los deudores en alto riesgo para hacerles seguimiento antes de que su mora avance. El
// score no decide quién se reporta.
import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Badge, Button, buttonClasses, Card, EmptyState, Icon, PageHeader, Spinner, Table } from '../../components/ui'
import { cx } from '../../components/ui/cx'
import { mensajeDeError } from '../../lib/api'
import { formatearCOP, formatearFechaISO, plural } from '../../lib/format'
import { usePageTitle } from '../../lib/usePageTitle'
import ScoreBar from './ScoreBar'
import { getScore, NIVEL_RIESGO, textoTendencia, VARIABLES_SCORE } from './scoreService'

const FILTROS = [
  ['TODOS', 'Todos'],
  ['ALTO', 'Alto'],
  ['MEDIO', 'Medio'],
  ['BAJO', 'Bajo'],
]

export default function ScorePage() {
  usePageTitle('Score de Riesgo')
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  const [nivel, setNivel] = useState('TODOS')

  useEffect(() => {
    let cancelado = false
    getScore().then(
      (d) => !cancelado && (setDatos(d), setError('')),
      (err) => !cancelado && setError(mensajeDeError(err)),
    )
    return () => {
      cancelado = true
    }
  }, [intento])

  return (
    <>
      <PageHeader title="Score de Riesgo de Incumplimiento">
        {datos?.fechaCorte && <Badge tone="info">Recalculado con el corte {formatearFechaISO(datos.fechaCorte)}</Badge>}
      </PageHeader>
      <div className="mb-5">
        <Alert tone="info">
          El score es una herramienta interna para anticipar la mora y hacer seguimiento. <b>No decide quién se reporta</b>: el reporte a TransUnion sigue las reglas de mora y
          de aviso previo.
        </Alert>
      </div>
      {error && (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Alert>No se pudo cargar el score de riesgo. {error}</Alert>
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
        <div role="status" aria-label="Cargando el score de riesgo" className="flex justify-center p-12">
          <Spinner className="size-6" />
        </div>
      )}
      {datos && (
        <>
          <AltoRiesgo datos={datos} />
          <ComoSeCalcula pesos={datos.pesos} />
          <div role="group" aria-label="Filtrar por nivel" className="mb-4 flex flex-wrap gap-2">
            {FILTROS.map(([valor, texto]) => {
              const cantidad = valor === 'TODOS' ? datos.deudores.length : datos.deudores.filter((d) => d.nivel === valor).length
              return (
                <button
                  key={valor}
                  type="button"
                  aria-pressed={nivel === valor}
                  onClick={() => setNivel(valor)}
                  className={cx(
                    'cursor-pointer rounded-full border px-4 py-2 text-[13px] font-semibold',
                    nivel === valor ? 'border-bosque bg-green-50 text-bosque-d' : 'border-line bg-white text-slate-700 hover:bg-slate-50',
                  )}
                >
                  {texto} ({cantidad})
                </button>
              )
            })}
          </div>
          <TablaDeudores deudores={datos.deudores.filter((d) => nivel === 'TODOS' || d.nivel === nivel)} />
        </>
      )}
    </>
  )
}

function AltoRiesgo({ datos }) {
  const id = useId()
  const alto = datos.deudores.filter((d) => d.nivel === 'ALTO')
  return (
    <section aria-labelledby={id} className="mb-6">
      <h2 id={id} className="font-hd text-lg font-bold">
        Deudores en alto riesgo
      </h2>
      <p className="mb-3 text-sm text-muted">Score igual o mayor a {datos.umbral}. Conviene contactarlos antes de que su mora avance.</p>
      {alto.length === 0 ? (
        <Card>
          <EmptyState>Ningún deudor supera el umbral de alto riesgo.</EmptyState>
        </Card>
      ) : (
        <ul aria-label="Deudores en alto riesgo" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {alto.map((d) => (
            <li key={d.nombreTitular}>
              <Card className="flex h-full flex-col gap-2.5 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <b>{d.nombreTitular}</b>
                    <div className="text-xs text-muted">{d.obligaciones.map((o) => o.numeroObligacion).join(', ')}</div>
                  </div>
                  <span className="rounded-lg bg-error-claro px-2.5 py-1 font-hd text-xl font-bold text-error-d" aria-label={`Score ${d.score}`}>
                    {d.score}
                  </span>
                </div>
                <div className="text-[13px] text-muted">
                  Pesa más: <b className="text-ink">{d.factorPrincipal}</b>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="off">{formatearCOP(d.valorMora)} en mora</Badge>
                  <Badge tone="off">{plural(d.diasMora, 'día', 'días')}</Badge>
                  <Badge tone="off">{textoTendencia(d.variables.tendencia)}</Badge>
                </div>
                <Link to={`/consulta?obligacion=${d.obligaciones[0].id}`} className={cx(buttonClasses({ variant: 'outline', size: 'sm' }), 'self-start')}>
                  Consultar obligación
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ComoSeCalcula({ pesos }) {
  const id = useId()
  return (
    <Card as="section" aria-labelledby={id} className="mb-6 p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="mt-0.5 text-bosque-d">
          <Icon name="sliders" size={22} />
        </span>
        <div>
          <h2 id={id} className="font-semibold">
            Cómo se calcula
          </h2>
          <p className="text-sm text-muted">Cada variable se lleva a una escala de 0 a 100 y se suma según su ponderación. Las ponderaciones y el umbral los define el Administrador.</p>
        </div>
      </div>
      <ul aria-label="Variables del score" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {VARIABLES_SCORE.map((v) => (
          <li key={v.clave} className="flex items-start gap-2.5 rounded-lg border border-slate-100 p-3">
            <Badge tone="info">{pesos[v.clave]} %</Badge>
            <span className="text-[13px]">
              <b>{v.nombre}</b>
              <span className="block text-xs text-muted">{v.ayuda}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function TablaDeudores({ deudores }) {
  return (
    <Card className="overflow-hidden">
      {deudores.length === 0 ? (
        <EmptyState>No hay deudores en este nivel.</EmptyState>
      ) : (
        <Table compact caption="Score de riesgo por deudor">
          <thead>
            <tr>
              <th scope="col">Deudor</th>
              <th scope="col">Score</th>
              <th scope="col">Nivel</th>
              <th scope="col" className="text-right!">
                Veces en mora
              </th>
              <th scope="col" className="text-right!">
                Monto promedio
              </th>
              <th scope="col">Tendencia</th>
              <th scope="col" className="text-right!">
                Pagos parciales
              </th>
              <th scope="col" className="text-right!">
                Mora actual
              </th>
            </tr>
          </thead>
          <tbody>
            {deudores.map((d) => (
              <tr key={d.nombreTitular}>
                <td>
                  {d.nombreTitular}
                  <div className="text-xs text-muted">{d.obligaciones.map((o) => o.numeroObligacion).join(', ')}</div>
                </td>
                <td>
                  <ScoreBar score={d.score} nivel={d.nivel} />
                </td>
                <td>
                  <Badge tone={NIVEL_RIESGO[d.nivel].tono}>{NIVEL_RIESGO[d.nivel].texto}</Badge>
                </td>
                <td className="text-right">{d.variables.vecesEnMora} de 12</td>
                <td className="text-right whitespace-nowrap">{formatearCOP(d.variables.montoPromedio)}</td>
                <td className="whitespace-nowrap">{textoTendencia(d.variables.tendencia)}</td>
                <td className="text-right">{d.variables.pagosParciales}</td>
                <td className="text-right whitespace-nowrap">{formatearCOP(d.valorMora)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  )
}
