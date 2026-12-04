// Revisión Jurídica (pantalla 23 de los mockups de la Iteración 3; RF56 propuesto en la guía, C-41), solo
// Analista. Lista las obligaciones cuyo primer reporte negativo sería más de 18 meses después de su fecha de
// exigibilidad, o con más de 8 años sin pago (dato caducado), y registra el concepto de jurídica. Mientras no
// lo tengan, se retienen del archivo para TransUnion.
import { useCallback, useEffect, useId, useState } from 'react'
import { Alert, Badge, Button, Card, EmptyState, Kpi, KpiGrid, PageHeader, Spinner, Table, useToast } from '../../components/ui'
import { mensajeDeError } from '../../lib/api'
import { formatearCOP, formatearFechaISO } from '../../lib/format'
import { usePageTitle } from '../../lib/usePageTitle'
import { ALERTA_JURIDICA, DECISION_JURIDICA } from '../compliance/textos'
import EstadoBadge from '../transunion/EstadoBadge'
import { descripcionEstado } from '../transunion/catalogosTU'
import ConceptModal from './ConceptModal'
import { getLegalReview, tiempoDesde } from './legalReviewService'

export default function LegalReviewPage() {
  usePageTitle('Revisión Jurídica')
  const toast = useToast()
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  const [caso, setCaso] = useState(null) // caso del modal

  useEffect(() => {
    let cancelado = false
    getLegalReview().then(
      (d) => !cancelado && (setDatos(d), setError('')),
      (err) => !cancelado && setError(mensajeDeError(err)),
    )
    return () => {
      cancelado = true
    }
  }, [intento])

  const guardado = useCallback(
    (actualizado) => {
      setCaso(null)
      toast.success(
        actualizado.concepto.decision === 'REPORTAR'
          ? `Concepto registrado: ${actualizado.numeroObligacion} vuelve a incluirse en el archivo.`
          : `Concepto registrado: ${actualizado.numeroObligacion} seguirá retenida del archivo.`,
      )
      setIntento((n) => n + 1)
    },
    [toast],
  )

  return (
    <>
      <PageHeader title="Revisión Jurídica" />
      <div className="mb-5">
        <Alert tone="aviso">
          El sistema bloquea para revisión jurídica toda obligación cuyo <b>primer reporte negativo</b> ocurriría más de <b>18 meses</b> después de su fecha de exigibilidad, e
          identifica las que llevan más de <b>8 años</b> desde la exigibilidad sin pago, porque su dato negativo ya caducó (Ley 1266, modificada por la Ley 2157). Mientras no tengan
          concepto de jurídica, se retienen del archivo para TransUnion.
        </Alert>
      </div>
      {error && (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Alert>No se pudo cargar la revisión jurídica. {error}</Alert>
          <Button variant="outline" size="sm" onClick={() => setIntento((n) => n + 1)}>
            Reintentar
          </Button>
        </div>
      )}
      {!datos && !error && (
        <div role="status" aria-label="Cargando la revisión jurídica" className="flex justify-center p-12">
          <Spinner className="size-6" />
        </div>
      )}
      {datos && (
        <>
          <KpiGrid label="Resumen de la revisión jurídica" columnas={3}>
            <Kpi valor={datos.resumen.pendientes} etiqueta="Pendientes de concepto" />
            <Kpi valor={datos.resumen.autorizadas} etiqueta="Autorizadas para reportar" />
            <Kpi valor={datos.resumen.noReportar} etiqueta="No se reportan" />
          </KpiGrid>
          <Seccion titulo={datos.fechaCorte ? `Corte ${formatearFechaISO(datos.fechaCorte)}` : 'Último corte'} casos={datos.obligaciones} vacio="Ninguna obligación tiene alerta jurídica en este corte." onConcepto={setCaso} />
          {datos.proximas.length > 0 && (
            <Seccion
              titulo={`Detectadas en el sistema comercial para el corte ${formatearFechaISO(datos.proximoCorte)}`}
              descripcion="Financiaciones nuevas que entrarán en primer reporte. Se retendrán al ejecutar la actualización mensual si no tienen concepto."
              casos={datos.proximas}
              proximas
              onConcepto={setCaso}
            />
          )}
          <ConceptModal caso={caso} onClose={() => setCaso(null)} onGuardado={guardado} />
        </>
      )}
    </>
  )
}

function Seccion({ titulo, descripcion, casos, vacio, proximas = false, onConcepto }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="mb-6">
      <h2 id={id} className="font-hd text-lg font-bold">
        {titulo}
      </h2>
      {descripcion && <p className="mb-3 text-sm text-muted">{descripcion}</p>}
      <Card className="mt-2 overflow-hidden">
        {casos.length === 0 ? (
          <EmptyState>{vacio}</EmptyState>
        ) : (
          <Table compact caption={titulo}>
            <thead>
              <tr>
                <th scope="col">Obligación</th>
                <th scope="col">Alerta</th>
                <th scope="col">Fecha de exigibilidad</th>
                <th scope="col" className="text-right!">
                  Valor en mora
                </th>
                <th scope="col">Concepto jurídico</th>
                <th scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {casos.map((c) => (
                <FilaCaso key={c.numeroObligacion} caso={c} proximas={proximas} onConcepto={onConcepto} />
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </section>
  )
}

function FilaCaso({ caso: c, proximas, onConcepto }) {
  const alerta = ALERTA_JURIDICA[c.alerta]
  return (
    <tr>
      <td className="whitespace-nowrap">
        <span className="font-mono">{c.numeroObligacion}</span>
        <div className="text-xs text-muted">{c.nombreTitular}</div>
        {c.estadoTu && (
          <div className="mt-1">
            <EstadoBadge codigo={c.estadoTu} descripcion={descripcionEstado(c.estadoTu)} />
          </div>
        )}
      </td>
      <td className="min-w-55">
        <Badge tone={alerta.tono}>{alerta.texto}</Badge>
        <div className="mt-1 text-xs text-muted">{alerta.detalle}</div>
      </td>
      <td className="whitespace-nowrap">
        {formatearFechaISO(c.fechaExigibilidad)}
        {c.mesesDesdeExigibilidad != null && <div className="text-xs text-muted">Hace {tiempoDesde(c.mesesDesdeExigibilidad)}</div>}
      </td>
      <td className="text-right whitespace-nowrap">{formatearCOP(c.valorMora)}</td>
      <td className="min-w-45">
        {c.concepto ? (
          <>
            <Badge tone={c.concepto.decision === 'REPORTAR' ? 'ok' : 'error'}>{DECISION_JURIDICA[c.concepto.decision]}</Badge>
            <div className="mt-1 text-xs text-muted">
              {c.concepto.referencia} · {formatearFechaISO(c.concepto.fecha)}
            </div>
          </>
        ) : (
          <Badge tone="aviso">{proximas ? 'Se retendrá al ingresar' : 'Retenida: pendiente de concepto'}</Badge>
        )}
      </td>
      <td>
        <Button variant="outline" size="sm" onClick={() => onConcepto(c)} aria-label={`${c.concepto ? 'Cambiar' : 'Registrar'} el concepto de ${c.numeroObligacion}`}>
          {c.concepto ? 'Cambiar concepto' : 'Registrar concepto'}
        </Button>
      </td>
    </tr>
  )
}
