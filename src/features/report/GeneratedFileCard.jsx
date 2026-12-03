// Tarjeta «Archivo generado» de la pantalla 12 (mockup v3: vReporteRes): nombre, estado, aviso de «no apto
// para envío» con su motivo (RF57), los conteos de registros, «Descargar archivo» (RF20) y la copia de
// respaldo que se guarda al generarlo, con su huella para comprobar qué se envió (RF34, contrato 0.11).
import { useId, useState } from 'react'
import { Alert, Button, Card, Dato, Icon, TextLink } from '../../components/ui'
import { formatearCOP, formatearFechaHora, formatearFechaISOLarga, plural } from '../../lib/format'
import { formatearTamano, huellaCorta } from '../backups/backupsMapper'
import EstadoArchivoBadge from './EstadoArchivoBadge'

// Como el mockup v3 (vReporteRes). La regla de redondeo de RF51 está por confirmar con TransUnion.
const miles = (pesos) => Math.round(pesos / 1000).toLocaleString('es-CO')

export default function GeneratedFileCard({ archivo, onDescargar, descargando, onDescargarRespaldo, descargandoRespaldo }) {
  const id = useId()
  return (
    <Card as="section" aria-labelledby={id} className="mb-5 p-6">
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <span className="mt-0.5 text-bosque-d">
          <Icon name="file" size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={id} className="font-semibold">
            Archivo generado
          </h2>
          <div className="font-mono text-sm text-muted">{archivo.nombre}</div>
        </div>
        <EstadoArchivoBadge archivo={archivo} />
      </div>
      {!archivo.aptoEnvio && (
        <div className="mb-4">
          <Alert>
            <b>No apto para envío:</b> {archivo.motivoNoApto ?? 'TransUnion lo rechazaría.'} Sirve para revisar el contenido.
          </Alert>
        </div>
      )}
      <dl className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Dato etiqueta="Obligaciones incluidas" valor={archivo.nRegistros} nota={`${plural(archivo.totalRegistros, 'línea', 'líneas')}, con encabezado y totales`} />
        <Dato
          etiqueta="No incluidas"
          valor={archivo.nExcluidas + archivo.nRetenidas}
          nota={`Cerradas antes o eliminadas${archivo.nRetenidas ? ` · ${plural(archivo.nRetenidas, 'retenida', 'retenidas')} por aviso previo o revisión jurídica` : ''}`}
        />
        <Dato etiqueta="Fecha de corte" valor={formatearFechaISOLarga(archivo.fechaCorte)} />
        <Dato
          etiqueta="Saldo del archivo"
          valor={formatearCOP(archivo.saldoTotal)}
          nota={`Se reporta en miles: ${miles(archivo.saldoTotal)}`}
        />
      </dl>
      <Button onClick={() => onDescargar(archivo)} loading={descargando}>
        {!descargando && <Icon name="download" size={16} />}
        Descargar archivo
      </Button>
      <p className="mt-2 text-xs text-muted">
        Archivo de texto de longitud fija.
      </p>
      <Respaldo archivo={archivo} onDescargar={onDescargarRespaldo} descargando={descargandoRespaldo} />
    </Card>
  )
}


function Respaldo({ archivo, onDescargar, descargando }) {
  const id = useId()
  const { respaldo } = archivo
  return (
    <section aria-labelledby={id} className="mt-5 border-t border-slate-100 pt-4">
      <h3 id={id} className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Icon name="shield" size={16} />
        Copia de respaldo
      </h3>
      {!respaldo ? (
        <p className="text-sm text-muted">Este archivo no tiene copia de respaldo: vuelve a generarlo antes de registrar su envío.</p>
      ) : (
        <>
          <p className="mb-3 text-sm text-muted">Se guardó sola al generar el archivo. Su huella digital permite comprobar que lo enviado es igual a lo guardado.</p>
          <dl className="mb-3 grid gap-4 sm:grid-cols-3">
            <Dato
              etiqueta="Huella digital (SHA-256)"
              valor={
                <span className="font-mono text-[13px]" title={respaldo.hash}>
                  {huellaCorta(respaldo.hash)}
                </span>
              }
            />
            <Dato etiqueta="Guardada el" valor={formatearFechaHora(respaldo.fecha)} />
            <Dato etiqueta="Tamaño" valor={formatearTamano(respaldo.tamanoBytes)} />
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" loading={descargando} onClick={() => onDescargar(archivo)}>
              {!descargando && <Icon name="download" size={14} />}
              Descargar respaldo
            </Button>
            <CopiarHuella hash={respaldo.hash} />
            <TextLink to="/respaldos">Ver todos los respaldos</TextLink>
          </div>
        </>
      )}
    </section>
  )
}

function CopiarHuella({ hash }) {
  const [copiada, setCopiada] = useState(false)
  if (!navigator.clipboard?.writeText) return null
  const copiar = () =>
    navigator.clipboard.writeText(hash).then(
      () => setCopiada(true),
      () => setCopiada(false),
    )
  return (
    <Button variant="ghost" size="sm" onClick={copiar} aria-label="Copiar la huella digital completa">
      {copiada ? 'Huella copiada' : 'Copiar huella'}
    </Button>
  )
}
