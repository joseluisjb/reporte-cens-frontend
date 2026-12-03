// Situación del aviso previo de una obligación para un corte (RF36): «A tiempo», «Fuera de plazo», «Rebotado» o
// «Sin aviso». Versión en texto con el tono de `Badge`; Omar puede darle el estilo del mockup (componente de su
// tarea 142), sin depender solo del color.
import { Badge } from '../../components/ui'
import { SITUACION_AVISO } from '../compliance/textos'

export default function SituacionAvisoBadge({ situacion }) {
  const datos = SITUACION_AVISO[situacion]
  if (!datos) return null
  return <Badge tone={datos.tono}>{datos.texto}</Badge>
}
