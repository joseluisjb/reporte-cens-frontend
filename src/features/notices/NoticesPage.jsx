// Aviso Previo al Deudor (pantalla 19 de los mockups de la Iteración 3, RF36 y RF37), solo Analista. Ninguna
// obligación se reporta en negativo sin un aviso al deudor con el plazo de la guía (C-39: 20 días calendario
// antes del corte, Ley 2157). Muestra las obligaciones en mora del próximo o del último corte con la situación
// de su aviso, deja enviar (correo o SMS) o registrar (carta) un aviso y enviar en lote los pendientes por correo.
import { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Card, EmptyState, Icon, Kpi, KpiGrid, PageHeader, Spinner, Table, useToast } from '../../components/ui'
import { cx } from '../../components/ui/cx'
import { mensajeDeError } from '../../lib/api'
import { formatearCOP, formatearFechaISO, plural } from '../../lib/format'
import { usePageTitle } from '../../lib/usePageTitle'
import { ESTADO_AVISO, MEDIO_AVISO } from '../compliance/textos'
import { getNotices, sendPendingNotices } from './noticesService'
import SendNoticeModal from './SendNoticeModal'
import SituacionAvisoBadge from './SituacionAvisoBadge'

// Qué pasa con la obligación en ese corte, según la situación (textos del mockup).
function textoSituacion(o, plazo) {
  if (o.situacion === 'A_TIEMPO') return 'Puede reportarse en negativo'
  if (o.situacion === 'FUERA_DE_PLAZO') return `En negativo desde el ${formatearFechaISO(o.puedeReportarDesde)}. En este corte se retiene`
  if (o.situacion === 'REBOTADO') return 'Envía el aviso por otro medio. Se retiene'
  return `Se retiene hasta enviar el aviso y cumplir ${plazo} días`
}

export default function NoticesPage() {
  usePageTitle('Aviso Previo al Deudor')
  const toast = useToast()
  const [fechaCorte, setFechaCorte] = useState(null) // null = el próximo corte
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  const [aEnviar, setAEnviar] = useState(null) // obligación del modal
  const [enviandoLote, setEnviandoLote] = useState(false)

  useEffect(() => {
    let cancelado = false
    getNotices(fechaCorte).then(
      (d) => !cancelado && (setDatos(d), setError('')),
      (err) => !cancelado && setError(mensajeDeError(err)),
    )
    return () => {
      cancelado = true
    }
  }, [fechaCorte, intento])

  const recargar = useCallback(() => setIntento((n) => n + 1), [])

  const enviarLote = async () => {
    setEnviandoLote(true)
    try {
      const { enviados } = await sendPendingNotices(datos.fechaCorte)
      toast.success(`${plural(enviados, 'aviso enviado', 'avisos enviados')} por correo para el corte ${formatearFechaISO(datos.fechaCorte)}.`)
      recargar()
    } catch (err) {
      toast.error(`No se pudieron enviar los avisos. ${mensajeDeError(err)}`)
    } finally {
      setEnviandoLote(false)
    }
  }

  const esProximo = datos && datos.fechaCorte === datos.proximoCorte
  const pendientesLote = esProximo ? datos.resumen.sinAviso : 0

  return (
    <>
      <PageHeader title="Aviso Previo al Deudor">
        {datos && (
          <Button onClick={enviarLote} loading={enviandoLote} disabled={!pendientesLote}>
            {!enviandoLote && <Icon name="send" size={16} />}
            Enviar avisos pendientes por correo ({pendientesLote})
          </Button>
        )}
      </PageHeader>
      {error && (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Alert>No se pudieron cargar los avisos previos. {error}</Alert>
          <Button variant="outline" size="sm" onClick={recargar}>
            Reintentar
          </Button>
        </div>
      )}
      {!datos && !error && (
        <div role="status" aria-label="Cargando los avisos previos" className="flex justify-center p-12">
          <Spinner className="size-6" />
        </div>
      )}
      {datos && (
        <>
          <div className="mb-5">
            <Alert tone="info">
              Ninguna obligación se reporta en negativo sin un aviso al deudor enviado con <b>{datos.plazoDias} días calendario o más</b> antes del corte (Ley 1266 de 2008, modificada
              por la Ley 2157 de 2021). Para el corte <b>{formatearFechaISO(datos.fechaCorte)}</b> el aviso debe salir a más tardar el <b>{formatearFechaISO(datos.fechaLimite)}</b>. Lo
              que no cumpla se retiene del archivo de ese corte.
            </Alert>
          </div>
          <div role="group" aria-label="Corte a revisar" className="mb-5 flex flex-wrap gap-2">
            <Pildora activa={esProximo} onClick={() => setFechaCorte(datos.proximoCorte)}>
              Próximo corte · {formatearFechaISO(datos.proximoCorte)}
            </Pildora>
            {datos.ultimoCorte && (
              <Pildora activa={!esProximo} onClick={() => setFechaCorte(datos.ultimoCorte)}>
                Último corte · {formatearFechaISO(datos.ultimoCorte)}
              </Pildora>
            )}
          </div>
          <KpiGrid label="Resumen de los avisos previos">
            <Kpi valor={datos.resumen.enMora} etiqueta="Obligaciones en mora" />
            <Kpi valor={datos.resumen.aTiempo} etiqueta="Con aviso a tiempo" />
            <Kpi valor={datos.resumen.fueraDePlazo} etiqueta="Aviso fuera de plazo" />
            <Kpi valor={datos.resumen.pendientes} etiqueta="Sin aviso o rebotado" />
          </KpiGrid>
          <Card className="overflow-hidden">
            {datos.obligaciones.length === 0 ? (
              <EmptyState>No hay obligaciones en mora para este corte.</EmptyState>
            ) : (
              <TablaAvisos obligaciones={datos.obligaciones} plazo={datos.plazoDias} onEnviar={setAEnviar} />
            )}
          </Card>
          <p className="mt-3.5 text-[13px] text-muted">
            Los avisos por correo y SMS los envía el servicio de notificaciones. Las cartas se registran a mano con la fecha de entrega. Cada aviso guarda la fecha y el medio de
            contacto usado.
          </p>
          <SendNoticeModal
            obligacion={aEnviar}
            fechaCorte={datos.fechaCorte}
            plazoDias={datos.plazoDias}
            onClose={() => setAEnviar(null)}
            onEnviado={(aviso, obligacion) => {
              setAEnviar(null)
              toast.success(`Aviso ${aviso.medio === 'CARTA' ? 'registrado' : 'enviado'} a ${obligacion.nombreTitular}.`)
              recargar()
            }}
          />
        </>
      )}
    </>
  )
}

function Pildora({ activa, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={activa}
      onClick={onClick}
      className={cx(
        'cursor-pointer rounded-full border px-4 py-2 text-[13px] font-semibold',
        activa ? 'border-bosque bg-green-50 text-bosque-d' : 'border-line bg-white text-slate-700 hover:bg-slate-50',
      )}
    >
      {children}
    </button>
  )
}

// Primero lo que hay que atender: sin aviso, rebotado, fuera de plazo y, al final, a tiempo.
const PRIORIDAD = { SIN_AVISO: 0, REBOTADO: 1, FUERA_DE_PLAZO: 2, A_TIEMPO: 3 }

function TablaAvisos({ obligaciones, plazo, onEnviar }) {
  const ordenadas = [...obligaciones].sort((a, b) => PRIORIDAD[a.situacion] - PRIORIDAD[b.situacion])
  return (
    <Table compact caption="Obligaciones en mora y su aviso previo">
      <thead>
        <tr>
          <th scope="col">Obligación y deudor</th>
          <th scope="col" className="text-right!">
            Valor en mora
          </th>
          <th scope="col">Último aviso (fecha, medio y contacto)</th>
          <th scope="col">Situación</th>
          <th scope="col">Acciones</th>
        </tr>
      </thead>
      <tbody>
        {ordenadas.map((o) => (
          <tr key={o.numeroObligacion}>
            <td className="whitespace-nowrap">
              <span className="font-mono">{o.numeroObligacion}</span>
              {o.ingresaEnCorte && (
                <div>
                  <span className="text-xs font-semibold text-info">Ingresa en este corte</span>
                </div>
              )}
              <div className="text-xs text-muted">{o.nombreTitular}</div>
            </td>
            <td className="text-right whitespace-nowrap">
              {formatearCOP(o.valorMora)}
              <div className="text-xs text-muted">
                {plural(o.diasMora, 'día', 'días')} · {plural(o.cuotasMora, 'cuota', 'cuotas')}
              </div>
            </td>
            <td className="whitespace-nowrap">
              {o.ultimoAviso ? (
                <>
                  {formatearFechaISO(o.ultimoAviso.fecha)}
                  <div className="text-xs text-muted">
                    {MEDIO_AVISO[o.ultimoAviso.medio]} · {o.ultimoAviso.contacto}
                  </div>
                  <div className="text-xs text-muted">
                    {ESTADO_AVISO[o.ultimoAviso.estado]} · {o.ultimoAviso.enviadoPor ?? 'Automático'}
                  </div>
                </>
              ) : (
                <span className="text-muted">—</span>
              )}
            </td>
            <td className="min-w-50">
              <SituacionAvisoBadge situacion={o.situacion} />
              <div className="mt-1 text-xs text-muted">{textoSituacion(o, plazo)}</div>
            </td>
            <td>
              {o.situacion === 'A_TIEMPO' ? (
                <span className="text-muted">—</span>
              ) : (
                <Button variant="outline" size="sm" onClick={() => onEnviar(o)} aria-label={`Enviar aviso a ${o.numeroObligacion}`}>
                  <Icon name="send" size={14} />
                  Enviar aviso
                </Button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}
