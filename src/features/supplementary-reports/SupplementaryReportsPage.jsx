// Reportes Complementarios (pantalla 17 de los mockups de la Iteración 3, RF33), solo Analista. Reportes de
// consulta en Excel o PDF, adicionales al archivo para TransUnion: se elige el tipo, el corte y el formato, se
// genera y se descarga. Cada reporte queda en la lista (y en la auditoría).
import { useCallback, useEffect, useId, useState } from 'react'
import { Alert, Badge, Button, Card, EmptyState, Icon, PageHeader, Select, Spinner, Table, useToast } from '../../components/ui'
import { cx } from '../../components/ui/cx'
import { mensajeDeError } from '../../lib/api'
import { formatearFechaHora, formatearFechaISO, plural } from '../../lib/format'
import { usePageTitle } from '../../lib/usePageTitle'
import { downloadReport, etiquetaFormato, FORMATOS_REPORTE, generateReport, getReportTypes, listReports } from './supplementaryReportsService'

export default function SupplementaryReportsPage() {
  usePageTitle('Reportes Complementarios')
  const toast = useToast()
  const [corteId, setCorteId] = useState(null) // null = el último
  const [tipos, setTipos] = useState(null) // { corteId, fechaCorte, cortes, tipos }
  const [tipo, setTipo] = useState('RESUMEN_CARTERA')
  const [formato, setFormato] = useState('XLSX')
  const [generando, setGenerando] = useState(false)
  const [reportes, setReportes] = useState(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  const [descargando, setDescargando] = useState(null) // id

  useEffect(() => {
    let cancelado = false
    Promise.all([getReportTypes(corteId), listReports()]).then(
      ([t, r]) => {
        if (cancelado) return
        setTipos(t)
        setReportes(r)
      },
      (err) => !cancelado && setError(mensajeDeError(err)),
    )
    return () => {
      cancelado = true
    }
  }, [corteId, intento])

  const generar = async () => {
    setGenerando(true)
    try {
      const { reporte, nombre } = await generateReport({ tipo, formato, corteId: tipos.corteId })
      setReportes((lista) => [reporte, ...(lista ?? [])])
      toast.success(`«${reporte.nombre}» generado en ${etiquetaFormato(reporte.formato)} con ${plural(reporte.filas, 'fila', 'filas')}: ${nombre}.`)
    } catch (err) {
      toast.error(`No se pudo generar el reporte. ${mensajeDeError(err)}`)
    } finally {
      setGenerando(false)
    }
  }

  const descargar = useCallback(
    async (reporte) => {
      setDescargando(reporte.id)
      try {
        toast.success(`Descarga iniciada: ${await downloadReport(reporte)}.`)
      } catch (err) {
        toast.error(`No se pudo descargar el reporte. ${mensajeDeError(err)}`)
      } finally {
        setDescargando(null)
      }
    },
    [toast],
  )

  return (
    <>
      <PageHeader title="Reportes Complementarios" />
      <p className="-mt-3 mb-5 text-sm text-muted">Reportes de consulta en Excel o PDF, adicionales al archivo que se envía a TransUnion.</p>
      {error && (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Alert>No se pudieron cargar los reportes. {error}</Alert>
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
      {!tipos && !error && (
        <div role="status" aria-label="Cargando los reportes" className="flex justify-center p-12">
          <Spinner className="size-6" />
        </div>
      )}
      {tipos && (
        <>
          <Card as="section" aria-label="Generar reporte" className="mb-6 p-6">
            <TiposDeReporte tipos={tipos.tipos} elegido={tipo} onElegir={setTipo} />
            <div className="mt-5 flex flex-wrap items-end gap-4">
              <Select label="Fecha de corte" className="w-52" value={String(tipos.corteId)} onChange={(e) => setCorteId(Number(e.target.value))}>
                {tipos.cortes.map((c) => (
                  <option key={c.corteId} value={c.corteId}>
                    {formatearFechaISO(c.fechaCorte)}
                  </option>
                ))}
              </Select>
              <div>
                <span id="rp-formato" className="mb-1.5 block text-[13px] font-semibold">
                  Formato
                </span>
                <div role="group" aria-labelledby="rp-formato" className="flex gap-2">
                  {FORMATOS_REPORTE.map((f) => (
                    <button
                      key={f.valor}
                      type="button"
                      aria-pressed={formato === f.valor}
                      onClick={() => setFormato(f.valor)}
                      className={cx(
                        'cursor-pointer rounded-full border px-4 py-2 text-[13px] font-semibold',
                        formato === f.valor ? 'border-bosque bg-green-50 text-bosque-d' : 'border-line bg-white text-slate-700 hover:bg-slate-50',
                      )}
                    >
                      {f.etiqueta}
                    </button>
                  ))}
                </div>
              </div>
              <Button className="ml-auto" onClick={generar} loading={generando}>
                {!generando && <Icon name="download" size={16} />}
                Generar y descargar
              </Button>
            </div>
          </Card>
          <Historial reportes={reportes} descargando={descargando} onDescargar={descargar} />
        </>
      )}
    </>
  )
}

// Las tarjetas de tipo de reporte: un grupo de opciones (radio), cada una con su descripción y sus filas.
function TiposDeReporte({ tipos, elegido, onElegir }) {
  const nombre = useId()
  return (
    <fieldset>
      <legend className="mb-2.5 text-[13px] font-semibold">Tipo de reporte</legend>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tipos.map((t) => (
          <label
            key={t.tipo}
            className={cx(
              'flex cursor-pointer gap-3 rounded-xl border p-4 has-focus-visible:ring-2 has-focus-visible:ring-bosque',
              elegido === t.tipo ? 'border-bosque bg-green-50' : 'border-line bg-white hover:bg-slate-50',
            )}
          >
            <input type="radio" name={nombre} value={t.tipo} checked={elegido === t.tipo} onChange={() => onElegir(t.tipo)} className="mt-1 accent-bosque-d" />
            <span className="flex flex-col gap-0.5">
              <b className="text-sm">{t.nombre}</b>
              <small className="text-xs text-muted">{t.descripcion}</small>
              <small className="mt-1.5 text-xs font-bold">{plural(t.filas, 'fila', 'filas')}</small>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Historial({ reportes, descargando, onDescargar }) {
  const id = useId()
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="font-hd text-lg font-bold">
        Reportes generados
      </h2>
      <p className="mb-3 text-sm text-muted">Cada exportación queda registrada en la auditoría.</p>
      <Card className="overflow-hidden">
        {!reportes?.length ? (
          <EmptyState>Aún no se ha generado ningún reporte.</EmptyState>
        ) : (
          <Table compact caption="Reportes generados">
            <thead>
              <tr>
                <th scope="col">Fecha y hora</th>
                <th scope="col">Usuario</th>
                <th scope="col">Reporte</th>
                <th scope="col">Fecha de corte</th>
                <th scope="col">Formato</th>
                <th scope="col" className="text-right!">
                  Filas
                </th>
                <th scope="col">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {reportes.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono whitespace-nowrap">{formatearFechaHora(r.fechaGeneracion)}</td>
                  <td className="whitespace-nowrap">{r.generadoPor ?? '—'}</td>
                  <td>{r.nombre}</td>
                  <td className="whitespace-nowrap">{r.fechaCorte ? formatearFechaISO(r.fechaCorte) : '—'}</td>
                  <td>
                    <Badge tone={r.formato === 'PDF' ? 'error' : 'ok'}>{etiquetaFormato(r.formato)}</Badge>
                  </td>
                  <td className="text-right">{r.filas}</td>
                  <td>
                    <Button variant="outline" size="sm" loading={descargando === r.id} onClick={() => onDescargar(r)} aria-label={`Descargar ${r.nombre}${r.fechaCorte ? ` del corte ${formatearFechaISO(r.fechaCorte)}` : ''}`}>
                      <Icon name="download" size={14} />
                      Descargar
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </section>
  )
}
