// Respaldos de los archivos para TransUnion (pantalla 18, RF34). Contrato 0.11, PROPUESTO: el backend todavía
// no tiene estas rutas; con VITE_USE_MOCKS=true responden los mocks. Solo Analista de Cartera.
import { api, ENDPOINTS } from '../../lib/api'
import { guardarArchivo, nombreDeDescarga } from '../../lib/descarga'
import { mapRespaldo } from './backupsMapper'

// Respaldos guardados, del más reciente al más antiguo.
export async function listBackups() {
  const { data } = await api.get(ENDPOINTS.respaldos)
  return data.map(mapRespaldo)
}

// Vuelve a calcular la huella de la copia y la compara con la registrada → el respaldo con `integro`.
export async function verifyBackup(id) {
  const { data } = await api.post(ENDPOINTS.respaldoVerificar(id))
  return mapRespaldo(data)
}

// Descarga la copia del archivo plano. Acepta un respaldo ({ id, nombreArchivo }) o un archivo con
// `respaldo` (pantalla 12). Devuelve el nombre con que se guardó.
export async function downloadBackup(origen) {
  const id = origen.respaldo ? origen.respaldo.id : origen.id
  const { data, headers } = await api.get(ENDPOINTS.respaldoDescarga(id), { responseType: 'blob', headers: { Accept: 'application/octet-stream, */*' } })
  const nombre = nombreDeDescarga(headers?.['content-disposition']) ?? origen.nombreArchivo ?? `${origen.nombre}.txt`
  guardarArchivo(data, nombre)
  return nombre
}
