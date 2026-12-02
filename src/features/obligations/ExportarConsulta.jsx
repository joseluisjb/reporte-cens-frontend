// «Exportar» de la pantalla 9 (Iteración 3, RF33 y RF39): descarga en Excel o CSV las obligaciones que
// cumplen los MISMOS filtros de la tabla, sin paginar (`GET /obligaciones/exportar/`).
import { useState } from 'react'
import { Button, Icon, useToast } from '../../components/ui'
import { mensajeDeError } from '../../lib/api'
import { plural } from '../../lib/format'
import { exportObligations } from './obligationsService'

const FORMATOS = [
  { formato: 'xlsx', etiqueta: 'Excel' },
  { formato: 'csv', etiqueta: 'CSV' },
]

export default function ExportarConsulta({ consulta, total }) {
  const toast = useToast()
  const [enCurso, setEnCurso] = useState(null) // 'xlsx' | 'csv' | null

  const exportar = async (formato) => {
    setEnCurso(formato)
    try {
      const { nombre, filas } = await exportObligations({ ...consulta, formato })
      toast.success(`Descarga iniciada: ${nombre}${filas == null ? '' : ` (${plural(filas, 'obligación', 'obligaciones')})`}.`)
    } catch (err) {
      toast.error(`No se pudo exportar la consulta. ${mensajeDeError(err)}`)
    } finally {
      setEnCurso(null)
    }
  }

  return (
    <div role="group" aria-label="Exportar la consulta" className="flex items-center gap-2">
      {FORMATOS.map(({ formato, etiqueta }) => (
        <Button
          key={formato}
          variant="outline"
          size="sm"
          loading={enCurso === formato}
          disabled={!total || (enCurso !== null && enCurso !== formato)}
          onClick={() => exportar(formato)}
          aria-label={`Exportar la consulta a ${etiqueta}`}
        >
          {enCurso !== formato && <Icon name="download" size={14} />}
          {etiqueta}
        </Button>
      ))}
    </div>
  )
}
