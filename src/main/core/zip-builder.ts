import { crc32 as nodeCrc32, deflateRawSync, inflateRawSync } from 'node:zlib'

export interface ZipInputEntry {
  /** Path relatif di dalam arsip ZIP (gunakan slash `/`). */
  name: string
  data: Buffer
  /** `auto`: DEFLATE untuk teks, STORE untuk binary media agar cepat & ringan. */
  method?: 'auto' | 'store' | 'deflate'
}

export interface ZipParsedEntry {
  name: string
  method: number
  crc32: number
  compressedSize: number
  uncompressedSize: number
  data: Buffer
}

const STORE_EXT_RE = /\.(mp4|mov|webm|mkv|m4v|png|jpe?g|webp|gif|avif|mp3|m4a|ogg|flac|aac|zip)$/i

/** IEEE 802.3 CRC-32 fallback-safe helper (memakai zlib.crc32 bawaan Node 24). */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

export function computeCrc32(buf: Buffer): number {
  if (typeof nodeCrc32 === 'function') {
    return nodeCrc32(buf) >>> 0
  }
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function toDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear())
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hours = date.getHours()
  const mins = date.getMinutes()
  const secs = Math.floor(date.getSeconds() / 2)
  const dosTime = (hours << 11) | (mins << 5) | secs
  const dosDate = ((year - 1980) << 9) | (month << 5) | day
  return { dosTime, dosDate }
}

/**
 * Zero-dependency standard PKZIP writer (UTF-8 flag 0x0800, DEFLATE untuk teks,
 * STORE untuk media biner). Kompatibel dengan Windows Explorer, macOS, Linux,
 * dan agen AI cloud (muse.ai).
 */
export function createZipArchive(entries: ReadonlyArray<ZipInputEntry>, now = new Date()): Buffer {
  const { dosTime, dosDate } = toDosDateTime(now)
  const localChunks: Buffer[] = []
  const centralChunks: Buffer[] = []
  let offset = 0

  for (const entry of entries) {
    const cleanName = entry.name.replace(/\\/g, '/').replace(/^\/+/, '')
    const nameBuf = Buffer.from(cleanName, 'utf8')
    const rawData = entry.data
    const crc = computeCrc32(rawData)

    const shouldStore =
      entry.method === 'store' ||
      (entry.method !== 'deflate' && (STORE_EXT_RE.test(cleanName) || rawData.length < 32))

    let method = 0
    let compData = rawData
    if (!shouldStore) {
      const deflated = deflateRawSync(rawData, { level: 6 })
      if (deflated.length < rawData.length) {
        method = 8
        compData = deflated
      }
    }

    // Local File Header (30 bytes + filename)
    const lfh = Buffer.alloc(30)
    lfh.writeUInt32LE(0x04034b50, 0) // signature
    lfh.writeUInt16LE(20, 4) // version needed (2.0)
    lfh.writeUInt16LE(0x0800, 6) // UTF-8 filename flag
    lfh.writeUInt16LE(method, 8)
    lfh.writeUInt16LE(dosTime, 10)
    lfh.writeUInt16LE(dosDate, 12)
    lfh.writeUInt32LE(crc, 14)
    lfh.writeUInt32LE(compData.length, 18)
    lfh.writeUInt32LE(rawData.length, 22)
    lfh.writeUInt16LE(nameBuf.length, 26)
    lfh.writeUInt16LE(0, 28) // extra len

    localChunks.push(lfh, nameBuf, compData)

    // Central Directory Header (46 bytes + filename)
    const cdh = Buffer.alloc(46)
    cdh.writeUInt32LE(0x02014b50, 0) // signature
    cdh.writeUInt16LE(20, 4) // version made by
    cdh.writeUInt16LE(20, 6) // version needed
    cdh.writeUInt16LE(0x0800, 8) // UTF-8 flag
    cdh.writeUInt16LE(method, 10)
    cdh.writeUInt16LE(dosTime, 12)
    cdh.writeUInt16LE(dosDate, 14)
    cdh.writeUInt32LE(crc, 16)
    cdh.writeUInt32LE(compData.length, 20)
    cdh.writeUInt32LE(rawData.length, 24)
    cdh.writeUInt16LE(nameBuf.length, 28)
    cdh.writeUInt16LE(0, 30) // extra len
    cdh.writeUInt16LE(0, 32) // comment len
    cdh.writeUInt16LE(0, 34) // disk number
    cdh.writeUInt16LE(0, 36) // internal attrs
    cdh.writeUInt32LE(0, 38) // external attrs
    cdh.writeUInt32LE(offset, 42) // relative offset of local header

    centralChunks.push(cdh, nameBuf)
    offset += lfh.length + nameBuf.length + compData.length
  }

  const centralDirBuf = Buffer.concat(centralChunks)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4) // disk number
  eocd.writeUInt16LE(0, 6) // disk with CD
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralDirBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20) // comment len

  return Buffer.concat([...localChunks, centralDirBuf, eocd])
}

/** Reader ringan untuk memverifikasi isi & integritas arsip ZIP pada pengujian. */
export function listZipEntries(zipBuf: Buffer): ZipParsedEntry[] {
  // Cari End of Central Directory (EOCD) dari belakang
  let eocdOffset = -1
  for (let i = zipBuf.length - 22; i >= 0; i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) throw new Error('EOCD ZIP tidak ditemukan')

  const totalEntries = zipBuf.readUInt16LE(eocdOffset + 10)
  const cdOffset = zipBuf.readUInt32LE(eocdOffset + 16)
  const entries: ZipParsedEntry[] = []

  let ptr = cdOffset
  for (let i = 0; i < totalEntries; i++) {
    if (zipBuf.readUInt32LE(ptr) !== 0x02014b50) {
      throw new Error('Central Directory Header ZIP tidak valid')
    }
    const method = zipBuf.readUInt16LE(ptr + 10)
    const crc32 = zipBuf.readUInt32LE(ptr + 16)
    const compressedSize = zipBuf.readUInt32LE(ptr + 20)
    const uncompressedSize = zipBuf.readUInt32LE(ptr + 24)
    const nameLen = zipBuf.readUInt16LE(ptr + 28)
    const extraLen = zipBuf.readUInt16LE(ptr + 30)
    const commentLen = zipBuf.readUInt16LE(ptr + 32)
    const localOffset = zipBuf.readUInt32LE(ptr + 42)
    const name = zipBuf.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8')

    const lfhNameLen = zipBuf.readUInt16LE(localOffset + 26)
    const lfhExtraLen = zipBuf.readUInt16LE(localOffset + 28)
    const dataStart = localOffset + 30 + lfhNameLen + lfhExtraLen
    const compData = zipBuf.subarray(dataStart, dataStart + compressedSize)
    const data = method === 8 ? inflateRawSync(compData) : Buffer.from(compData)

    entries.push({ name, method, crc32, compressedSize, uncompressedSize, data })
    ptr += 46 + nameLen + extraLen + commentLen
  }

  return entries
}
