// Traduce los respaldos (contrato 0.11, RF34) al formato de la interfaz.
//   Respaldo → { id, archivoId, nombreArchivo, corteId, fechaCorte, fecha (Date), usuario, obligacionesFuente, pagos,
//                tamanoBytes, hash, verificadoEn (Date | null), integro (true | false | null), archivoEnviado }
import { soloFecha } from '../../lib/format'

export const mapRespaldo = (raw) => ({
  id: raw.id,
  archivoId: raw.archivo_id,
  nombreArchivo: raw.nombre_archivo,
  corteId: raw.corte_id,
  fechaCorte: soloFecha(raw.fecha_corte),
  fecha: new Date(raw.fecha_respaldo),
  usuario: raw.usuario ?? null,
  obligacionesFuente: raw.obligaciones_fuente,
  pagos: raw.pagos,
  tamanoBytes: raw.tamano_bytes,
  hash: raw.hash_sha256,
  verificadoEn: raw.verificado_en ? new Date(raw.verificado_en) : null,
  integro: raw.integro ?? null,
  archivoEnviado: raw.archivo_enviado,
})

// 10230 → '10 KB'; 512 → '512 bytes' (como el mockup, con coma decimal).
export function formatearTamano(bytes) {
  if (bytes == null) return '—'
  if (bytes < 1024) return `${bytes} ${bytes === 1 ? 'byte' : 'bytes'}`
  return `${(bytes / 1024).toLocaleString('es-CO', { maximumFractionDigits: 1 })} KB`
}

// Huella larga: el principio y el final (la completa va en el título y al copiarla).
export const huellaCorta = (hash) => (hash ? `${hash.slice(0, 12)}…${hash.slice(-8)}` : '—')
