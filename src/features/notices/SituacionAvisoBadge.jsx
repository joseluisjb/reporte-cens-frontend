// Situación del aviso previo de una obligación para un corte (RF36): «A tiempo», «Fuera de plazo», «Rebotado» o
// «Sin aviso». Autor: Angel Jhoan Díaz Vanegas (tarea 142), con icono y texto siempre visible para no depender
// solo del color.
import { Badge, Icon } from '../../components/ui'
import { SITUACION_AVISO } from '../compliance/textos'

const ICONO_SITUACION = {
  A_TIEMPO: 'checkCircle',
  FUERA_DE_PLAZO: 'clock',
  REBOTADO: 'xCircle',
  SIN_AVISO: 'warn',
}

export default function SituacionAvisoBadge({ situacion }) {
  const datos = SITUACION_AVISO[situacion]
  if (!datos) return null
  const icono = ICONO_SITUACION[situacion]
  return (
    <Badge tone={datos.tono} className="inline-flex items-center gap-1">
      {icono && <Icon name={icono} size={13} />}
      <span>{datos.texto}</span>
    </Badge>
  )
}
