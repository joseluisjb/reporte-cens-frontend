// Consulta de Obligación (pantalla 16 de los mockups de la Iteración 3, RF32), solo Analista. Busca una
// obligación (número, deudor o últimos dígitos de la identificación) y muestra en pantalla su estado, su
// histórico, los archivos para TransUnion en que se incluyó y sus avisos previos (RF37), sin generar el archivo
// completo. El histórico se exporta en Excel o PDF (RF33). La obligación abierta vive en la URL
// (`?obligacion=7`), así el Score de Riesgo puede enlazar aquí.
import { useCallback, useEffect, useId, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Alert, Badge, Button, Card, Dato, EmptyState, Icon, PageHeader, SearchBox, Spinner, Table, useToast } from '../../components/ui'
import { cx } from '../../components/ui/cx'
import { mensajeDeError } from '../../lib/api'
import { formatearCOP, formatearDias, formatearFechaHora, formatearFechaISO, plural } from '../../lib/format'
import { usePageTitle } from '../../lib/usePageTitle'
import { ALERTA_JURIDICA, ESTADO_AVISO, MEDIO_AVISO, MOTIVO_RETENCION, SITUACION_AVISO } from '../compliance/textos'
import EstadoArchivoBadge from '../report/EstadoArchivoBadge'
import { FORMATOS_REPORTE, generateReport } from '../supplementary-reports/supplementaryReportsService'
import EstadoBadge from '../transunion/EstadoBadge'
import { getObligation, getObligationCompliance, getObligationReports, getObligationTimeline, listObligations } from './inquiryService'

const ESPERA_BUSQUEDA_MS = 300
const LIMITE_RESULTADOS = 100
const enteroPositivo = (texto) => (/^[1-9]\d{0,9}$/.test(texto ?? '') ? Number(texto) : null)

export default function InquiryPage() {
  usePageTitle('Consulta de Obligación')
  const [params, setParams] = useSearchParams()
  const seleccionada = enteroPositivo(params.get('obligacion'))
  const consultar = useCallback(
    (id) => {
      setParams((actuales) => {
        const siguientes = new URLSearchParams(actuales)
        siguientes.set('obligacion', String(id))
        return siguientes
      })
      window.scrollTo?.(0, 0)
    },
    [setParams],
  )

  return (
    <>
      <PageHeader title="Consulta de Obligación" />
      <p className="-mt-3 mb-5 text-sm text-muted">
        Consulta en pantalla el estado y el histórico de una obligación sin generar el archivo completo. La identificación del titular se muestra enmascarada.
      </p>
      {seleccionada && <DetalleObligacion key={seleccionada} id={seleccionada} />}
      <Buscador seleccionada={seleccionada} onConsultar={consultar} />
    </>
  )
}

// Búsqueda y tabla de obligaciones. La búsqueda va al servidor cuando el usuario deja de escribir.
function Buscador({ seleccionada, onConsultar }) {
  const [texto, setTexto] = useState('')
  const [q, setQ] = useState('')
  const [resultado, setResultado] = useState(null) // { items, total, q } | null
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    const t = setTimeout(() => setQ(texto.trim()), ESPERA_BUSQUEDA_MS)
    return () => clearTimeout(t)
  }, [texto])

  useEffect(() => {
    let cancelado = false
    listObligations({ q, limite: LIMITE_RESULTADOS }).then(
      (r) => !cancelado && (setResultado({ ...r, q }), setError('')),
      (err) => !cancelado && setError(mensajeDeError(err)),
    )
    return () => {
      cancelado = true
    }
  }, [q, intento])

  return (
    <>
      <div className="mb-3.5 flex flex-wrap items-center gap-3">
        <SearchBox
          className="w-90"
          label="Buscar obligación"
          placeholder="Número de obligación, deudor o últimos dígitos de la identificación"
          maxLength={60}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        {resultado && (
          <p role="status" className="text-[13px] text-muted">
            {plural(resultado.total, 'obligación', 'obligaciones')}
          </p>
        )}
      </div>
      {error && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Alert>No se pudieron cargar las obligaciones. {error}</Alert>
          <Button variant="outline" size="sm" onClick={() => setIntento((n) => n + 1)}>
            Reintentar
          </Button>
        </div>
      )}
      {!resultado && !error && (
        <div role="status" aria-label="Cargando obligaciones" className="flex justify-center p-12">
          <Spinner className="size-6" />
        </div>
      )}
      {resultado && (
        <Card className="overflow-hidden" aria-busy={resultado.q !== q || undefined}>
          {resultado.items.length === 0 ? (
            <EmptyState>No hay obligaciones que coincidan con la búsqueda.</EmptyState>
          ) : (
            <Table compact caption="Obligaciones para consultar">
              <thead>
                <tr>
                  <th scope="col">Número de Obligación</th>
                  <th scope="col">Deudor</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="text-right!">
                    Valor en mora
                  </th>
                  <th scope="col">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {resultado.items.map((o) => (
                  <tr key={o.id} className={cx(seleccionada === o.id && 'bg-green-50!')} aria-current={seleccionada === o.id || undefined}>
                    <td className="font-mono whitespace-nowrap">{o.numeroObligacion}</td>
                    <td>
                      {o.nombreTitular}
                      <div className="text-xs text-muted">{o.identificacion}</div>
                    </td>
                    <td className="whitespace-nowrap">
                      <EstadoBadge codigo={o.estado?.codigo} descripcion={o.estado?.descripcion} />
                    </td>
                    <td className="text-right whitespace-nowrap">{formatearCOP(o.valorMora)}</td>
                    <td>
                      <Button variant="outline" size="sm" onClick={() => onConsultar(o.id)} aria-label={`Consultar la obligación ${o.numeroObligacion}`}>
                        Consultar
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}
    </>
  )
}

// Detalle de la obligación elegida: datos, aviso previo, histórico, archivos y avisos.
function DetalleObligacion({ id }) {
  const idTitulo = useId()
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let cancelado = false
    Promise.all([getObligation(id), getObligationTimeline(id), getObligationReports(id), getObligationCompliance(id)]).then(
      ([obligacion, eventos, reportes, cumplimiento]) => !cancelado && setDatos({ obligacion, eventos, reportes, cumplimiento }),
      (err) => !cancelado && setError(mensajeDeError(err)),
    )
    return () => {
      cancelado = true
    }
  }, [id, intento])

  if (error) {
    return (
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Alert>No se pudo cargar la obligación. {error}</Alert>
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
    )
  }
  if (!datos) {
    return (
      <div role="status" aria-label="Cargando la obligación" className="mb-5 flex justify-center p-8">
        <Spinner className="size-6" />
      </div>
    )
  }
  const { obligacion: o, eventos, reportes, cumplimiento: c } = datos
  const alerta = c.alertaJuridica ? ALERTA_JURIDICA[c.alertaJuridica] : null
  return (
    <Card as="section" aria-labelledby={idTitulo} className="mb-6 p-6">
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <span className="mt-0.5 text-bosque-d">
          <Icon name="file" size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={idTitulo} className="font-semibold">
            Obligación <span className="font-mono">{o.numeroObligacion}</span>
          </h2>
          <div className="text-sm text-muted">
            {o.nombreTitular} · {o.identificacion}
            {o.concepto?.descripcion && ` · Concepto ${o.concepto.descripcion}`}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <EstadoBadge codigo={o.estado?.codigo} descripcion={o.estado?.descripcion} />
            {o.enReclamo && <Badge tone="aviso">En reclamo</Badge>}
            {o.eliminada && <Badge tone="error">Eliminada en TransUnion</Badge>}
            {alerta && <Badge tone={alerta.tono}>{alerta.texto}</Badge>}
          </div>
        </div>
        <ExportarHistorico obligacion={o} />
      </div>

      <dl className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Dato etiqueta="Saldo" valor={formatearCOP(o.valorSaldo)} />
        <Dato etiqueta="Valor en mora" valor={formatearCOP(o.valorMora)} />
        <Dato etiqueta="Días de mora" valor={formatearDias(o.diasMora)} />
        <Dato etiqueta="Edad de mora" valor={o.edadMora ? `${o.edadMora.codigo} · ${o.edadMora.descripcion}` : '—'} />
        <Dato etiqueta="Cuotas en mora" valor={o.cuotasMora} />
        <Dato etiqueta="Fecha de exigibilidad" valor={o.fechaExigibilidad ? formatearFechaISO(o.fechaExigibilidad) : '—'} />
        <Dato etiqueta="Valor de la cuota" valor={formatearCOP(o.valorCuota)} />
        <Dato etiqueta="Ingreso al sistema" valor={o.fechaIngreso ? formatearFechaISO(o.fechaIngreso) : '—'} />
      </dl>

      {c.enMora && <AvisoPrevio cumplimiento={c} />}

      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 text-sm font-semibold">Histórico de estados</h3>
          <Table compact caption="Histórico de estados">
            <thead>
              <tr>
                <th scope="col">Fecha</th>
                <th scope="col">Estado</th>
                <th scope="col">Edad</th>
                <th scope="col">Novedad</th>
              </tr>
            </thead>
            <tbody>
              {eventos.map((e, i) => (
                <tr key={`${e.fecha}-${i}`}>
                  <td className="whitespace-nowrap">{formatearFechaISO(e.fecha)}</td>
                  <td className="whitespace-nowrap">
                    <EstadoBadge codigo={e.estado?.codigo} descripcion={e.estado?.descripcion} />
                  </td>
                  <td className="whitespace-nowrap">{e.edadMora?.codigo ?? '—'}</td>
                  <td>{e.descripcion}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
        <div>
          <h3 className="mb-2 text-sm font-semibold">Reportes a TransUnion</h3>
          {reportes.length === 0 ? (
            <p className="text-sm text-muted">Todavía no se ha incluido en ningún archivo.</p>
          ) : (
            <Table compact caption="Reportes a TransUnion">
              <thead>
                <tr>
                  <th scope="col">Corte</th>
                  <th scope="col">Archivo</th>
                  <th scope="col">Generado</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {reportes.map((r) => (
                  <tr key={r.archivoId}>
                    <td className="whitespace-nowrap">{formatearFechaISO(r.fechaCorte)}</td>
                    <td className="font-mono">{r.nombre}</td>
                    <td className="whitespace-nowrap">{formatearFechaHora(r.fechaGeneracion)}</td>
                    <td className="whitespace-nowrap">
                      <EstadoArchivoBadge archivo={r} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          <h3 className="mt-5 mb-2 text-sm font-semibold">Avisos previos enviados</h3>
          {c.avisos.length === 0 ? (
            <p className="text-sm text-muted">No se le ha enviado ningún aviso.</p>
          ) : (
            <Table compact caption="Avisos previos enviados">
              <thead>
                <tr>
                  <th scope="col">Fecha</th>
                  <th scope="col">Medio</th>
                  <th scope="col">Contacto</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {c.avisos.map((a) => (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap">{formatearFechaISO(a.fecha)}</td>
                    <td>{MEDIO_AVISO[a.medio] ?? a.medio}</td>
                    <td className="whitespace-nowrap">{a.contacto}</td>
                    <td>{ESTADO_AVISO[a.estado] ?? a.estado}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>
      </div>
    </Card>
  )
}

// Nota del aviso previo de una obligación en mora: el último aviso válido, su situación y si se retiene.
function AvisoPrevio({ cumplimiento: c }) {
  const ultimo = c.avisos[0]
  const situacion = SITUACION_AVISO[c.situacionAviso]
  const motivo = c.retencion === 'REVISION_JURIDICA' && c.conceptoJuridico?.decision === 'NO_REPORTAR' ? 'jurídica indicó no reportar' : MOTIVO_RETENCION[c.retencion]
  return (
    <Alert tone={c.retencion ? 'aviso' : 'info'}>
      Aviso previo:{' '}
      {ultimo && (
        <>
          {formatearFechaISO(ultimo.fecha)} por {(MEDIO_AVISO[ultimo.medio] ?? ultimo.medio).toLowerCase()} ({ultimo.contacto}) ·{' '}
        </>
      )}
      {situacion && <Badge tone={situacion.tono}>{situacion.texto}</Badge>}{' '}
      {c.retencion ? (
        <>
          <b>Retenida en el corte {formatearFechaISO(c.fechaCorte)}:</b> {motivo}.
        </>
      ) : (
        <>Puede reportarse en negativo en el corte {formatearFechaISO(c.fechaCorte)}.</>
      )}
    </Alert>
  )
}

function ExportarHistorico({ obligacion }) {
  const toast = useToast()
  const [enCurso, setEnCurso] = useState(null)
  const exportar = async (formato) => {
    setEnCurso(formato)
    try {
      const { nombre } = await generateReport({ tipo: 'HISTORICO_OBLIGACION', formato, obligacionId: obligacion.id })
      toast.success(`Histórico de ${obligacion.numeroObligacion} exportado: ${nombre}.`)
    } catch (err) {
      toast.error(`No se pudo exportar el histórico. ${mensajeDeError(err)}`)
    } finally {
      setEnCurso(null)
    }
  }
  return (
    <div role="group" aria-label="Exportar el histórico" className="flex gap-2">
      {FORMATOS_REPORTE.map(({ valor, etiqueta }) => (
        <Button key={valor} variant="outline" size="sm" loading={enCurso === valor} disabled={enCurso !== null && enCurso !== valor} onClick={() => exportar(valor)} aria-label={`Exportar el histórico en ${etiqueta}`}>
          {enCurso !== valor && <Icon name="download" size={14} />}
          {etiqueta}
        </Button>
      ))}
    </div>
  )
}
