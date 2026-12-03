// Respaldos de los Reportes (pantalla 18 de los mockups de la Iteración 3, RF34), solo Analista. Cada archivo
// para TransUnion guarda al generarse una copia del archivo plano y de la información fuente del corte; sin
// ella no se registra el envío. Aquí se ven, se verifica su integridad (la huella) y se descargan.
import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Button, Card, EmptyState, Icon, Kpi, KpiGrid, PageHeader, Spinner, Table, useToast } from '../../components/ui'
import { mensajeDeError } from '../../lib/api'
import { formatearFechaHora, formatearFechaISO, plural } from '../../lib/format'
import { usePageTitle } from '../../lib/usePageTitle'
import { formatearTamano, huellaCorta } from './backupsMapper'
import { downloadBackup, listBackups, verifyBackup } from './backupsService'

export default function BackupsPage() {
  usePageTitle('Respaldos de los Reportes')
  const toast = useToast()
  const [respaldos, setRespaldos] = useState(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  const [enCurso, setEnCurso] = useState(null) // { id, accion: 'verificar' | 'descargar' } | null

  useEffect(() => {
    let cancelado = false
    listBackups().then(
      (r) => !cancelado && setRespaldos(r),
      (err) => !cancelado && setError(mensajeDeError(err)),
    )
    return () => {
      cancelado = true
    }
  }, [intento])

  const verificar = useCallback(
    async (respaldo) => {
      setEnCurso({ id: respaldo.id, accion: 'verificar' })
      try {
        const verificado = await verifyBackup(respaldo.id)
        setRespaldos((lista) => lista.map((r) => (r.id === verificado.id ? verificado : r)))
        if (verificado.integro) toast.success(`La huella coincide: el respaldo del corte ${formatearFechaISO(verificado.fechaCorte)} está íntegro.`)
        else toast.error(`La huella no coincide: el respaldo del corte ${formatearFechaISO(verificado.fechaCorte)} cambió. Avisa al Administrador.`)
      } catch (err) {
        toast.error(`No se pudo verificar el respaldo. ${mensajeDeError(err)}`)
      } finally {
        setEnCurso(null)
      }
    },
    [toast],
  )

  const descargar = useCallback(
    async (respaldo) => {
      setEnCurso({ id: respaldo.id, accion: 'descargar' })
      try {
        const nombre = await downloadBackup(respaldo)
        toast.success(`Descarga iniciada: ${nombre}.`)
      } catch (err) {
        toast.error(`No se pudo descargar el respaldo. ${mensajeDeError(err)}`)
      } finally {
        setEnCurso(null)
      }
    },
    [toast],
  )

  return (
    <>
      <PageHeader title="Respaldos de los Reportes" />
      <div className="mb-5">
        <Alert tone="info">
          Cada vez que se genera un archivo para TransUnion se guarda una copia del archivo y de la información fuente del corte. Sin esa copia no se puede
          registrar el envío. El tiempo de conservación de los respaldos se definirá con CENS.
        </Alert>
      </div>
      {error && (
        <div className="flex flex-wrap items-center gap-3">
          <Alert>No se pudieron cargar los respaldos. {error}</Alert>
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
      {!respaldos && !error && (
        <div role="status" aria-label="Cargando los respaldos" className="flex justify-center p-12">
          <Spinner className="size-6" />
        </div>
      )}
      {respaldos && (
        <>
          <Indicadores respaldos={respaldos} />
          <Card className="overflow-hidden">
            {respaldos.length === 0 ? (
              <EmptyState>Aún no hay respaldos: se guardan al generar el archivo para TransUnion.</EmptyState>
            ) : (
              <TablaRespaldos respaldos={respaldos} enCurso={enCurso} onVerificar={verificar} onDescargar={descargar} />
            )}
          </Card>
        </>
      )}
    </>
  )
}

function Indicadores({ respaldos }) {
  const ultimo = respaldos[0]
  const total = respaldos.reduce((suma, r) => suma + (r.tamanoBytes ?? 0), 0)
  return (
    <KpiGrid label="Resumen de los respaldos" columnas={3}>
      <Kpi valor={respaldos.length} etiqueta="Respaldos guardados" />
      <Kpi valor={ultimo ? formatearFechaISO(ultimo.fechaCorte) : '—'} etiqueta="Último corte respaldado" nota={ultimo ? formatearFechaHora(ultimo.fecha) : null} />
      <Kpi valor={formatearTamano(total)} etiqueta="Espacio usado" />
    </KpiGrid>
  )
}

function TablaRespaldos({ respaldos, enCurso, onVerificar, onDescargar }) {
  return (
    <Table compact caption="Respaldos de los reportes">
      <thead>
        <tr>
          <th scope="col">Fecha y usuario</th>
          <th scope="col">Corte</th>
          <th scope="col">Contenido</th>
          <th scope="col" className="text-right!">
            Tamaño
          </th>
          <th scope="col">Huella (SHA-256)</th>
          <th scope="col">Estado</th>
          <th scope="col">Acciones</th>
        </tr>
      </thead>
      <tbody>
        {respaldos.map((r) => (
          <tr key={r.id}>
            <td className="whitespace-nowrap">
              <span className="font-mono">{formatearFechaHora(r.fecha)}</span>
              <div className="text-xs text-muted">{r.usuario ?? 'Sistema'}</div>
            </td>
            <td className="whitespace-nowrap">{formatearFechaISO(r.fechaCorte)}</td>
            <td>
              <span className="font-mono">{r.nombreArchivo}</span>
              <div className="text-xs text-muted">
                Archivo + datos fuente: {plural(r.obligacionesFuente, 'obligación', 'obligaciones')}, {plural(r.pagos, 'pago', 'pagos')} y parámetros del corte
              </div>
            </td>
            <td className="text-right whitespace-nowrap">{formatearTamano(r.tamanoBytes)}</td>
            <td className="font-mono whitespace-nowrap" title={r.hash}>
              {huellaCorta(r.hash)}
            </td>
            <td className="whitespace-nowrap">
              <EstadoVerificacion respaldo={r} />
              <div className="mt-1">
                <Badge tone={r.archivoEnviado ? 'ok' : 'off'}>{r.archivoEnviado ? 'Enviado' : 'Sin enviar'}</Badge>
              </div>
            </td>
            <td>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  loading={enCurso?.id === r.id && enCurso.accion === 'descargar'}
                  onClick={() => onDescargar(r)}
                  aria-label={`Descargar el respaldo del corte ${formatearFechaISO(r.fechaCorte)}`}
                >
                  <Icon name="download" size={14} />
                  Descargar
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  loading={enCurso?.id === r.id && enCurso.accion === 'verificar'}
                  onClick={() => onVerificar(r)}
                  aria-label={`Verificar el respaldo del corte ${formatearFechaISO(r.fechaCorte)}`}
                >
                  Verificar
                </Button>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}

function EstadoVerificacion({ respaldo: r }) {
  if (r.integro === null) return <Badge tone="off">Sin verificar</Badge>
  return (
    <>
      <Badge tone={r.integro ? 'ok' : 'error'}>{r.integro ? 'Íntegro' : 'No coincide'}</Badge>
      <div className="text-xs text-muted">{formatearFechaHora(r.verificadoEn)}</div>
    </>
  )
}
