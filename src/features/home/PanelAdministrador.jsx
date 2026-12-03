// Inicio del Administrador (mockup de la Iteración 3, vPanelAdmin): conceptos de energía activos, umbral de alto
// riesgo del score y la actividad reciente de la auditoría. Cada parte carga por su cuenta: si una falla, las
// demás se ven igual (la sesión vencida la detectan las demás pantallas).
import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { buttonClasses, Card, EmptyState, Icon, Spinner, Table } from '../../components/ui'
import { formatearFechaHora, plural } from '../../lib/format'
import { getActiveConceptsSummary, getRecentActivity, getScoreThreshold } from './panelService'

// Carga una promesa una vez → { estado: 'cargando' | 'listo' | 'error', datos }.
function useCarga(cargar) {
  const [resultado, setResultado] = useState({ estado: 'cargando', datos: null })
  useEffect(() => {
    let cancelado = false
    cargar().then(
      (datos) => !cancelado && setResultado({ estado: 'listo', datos }),
      () => !cancelado && setResultado({ estado: 'error', datos: null }),
    )
    return () => {
      cancelado = true
    }
  }, [cargar])
  return resultado
}

const cargarConceptos = () => getActiveConceptsSummary()
const cargarUmbral = () => getScoreThreshold()
const cargarActividad = () => getRecentActivity()

export default function PanelAdministrador() {
  return (
    <div className="mt-4 space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Tarjeta to="/parametrizacion" icono="gear" etiqueta="Conceptos de energía activos" carga={useCarga(cargarConceptos)} valor={(d) => d.conceptos} nota={(d) => plural(d.grupos, 'grupo', 'grupos')} />
        <Tarjeta to="/parametros-score" icono="sliders" etiqueta="Umbral de alto riesgo del score" carga={useCarga(cargarUmbral)} valor={(d) => d} nota={() => 'de 100'} />
      </div>
      <ActividadReciente carga={useCarga(cargarActividad)} />
    </div>
  )
}

function Tarjeta({ to, icono, etiqueta, carga, valor, nota }) {
  return (
    <Link to={to} className="block rounded-card border border-line bg-white p-5 hover:border-gris-d focus-visible:outline-bosque">
      <span className="text-bosque-d">
        <Icon name={icono} size={22} />
      </span>
      <span className="mt-2 block text-sm text-muted">{etiqueta}</span>
      {carga.estado === 'cargando' && <Spinner className="mt-1 size-5" />}
      {carga.estado === 'error' && <span className="block text-muted">No disponible</span>}
      {carga.estado === 'listo' && (
        <span className="block font-hd text-3xl font-bold">
          {valor(carga.datos)} <span className="text-[13px] font-semibold text-muted">{nota(carga.datos)}</span>
        </span>
      )}
    </Link>
  )
}

function ActividadReciente({ carga }) {
  const id = useId()
  return (
    <Card as="section" aria-labelledby={id} className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-5 pb-3">
        <h2 id={id} className="font-semibold">
          Actividad reciente
        </h2>
        <Link to="/auditoria" className={buttonClasses({ variant: 'outline', size: 'sm' })}>
          Ver auditoría completa
        </Link>
      </div>
      {carga.estado === 'cargando' && (
        <div role="status" aria-label="Cargando la actividad reciente" className="flex justify-center p-6">
          <Spinner className="size-5" />
        </div>
      )}
      {carga.estado === 'error' && <EmptyState>No se pudo cargar la actividad reciente.</EmptyState>}
      {carga.estado === 'listo' &&
        (carga.datos.length === 0 ? (
          <EmptyState>Aún no hay actividad registrada.</EmptyState>
        ) : (
          <Table compact caption="Actividad reciente">
            <thead>
              <tr>
                <th scope="col">Fecha y hora</th>
                <th scope="col">Usuario</th>
                <th scope="col">Acción</th>
                <th scope="col">Módulo</th>
              </tr>
            </thead>
            <tbody>
              {carga.datos.map((a) => (
                <tr key={a.id}>
                  <td className="font-mono whitespace-nowrap">{formatearFechaHora(a.fechaHora)}</td>
                  <td className="whitespace-nowrap">{a.usuario ?? 'Sistema'}</td>
                  <td>{a.accion}</td>
                  <td>{a.modulo}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ))}
    </Card>
  )
}
