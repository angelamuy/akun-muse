import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from 'node:crypto'

export interface DpapiProvider {
  isAvailable: () => boolean
  encrypt: (plain: string) => Buffer
  decrypt: (cipher: Buffer) => string
}

const DPAPI_PREFIX = 'dpapi:'
const PLAIN_TEST_PREFIX = 'plain:'

/**
 * PV-01: Lindungi draf lokal per pengguna Windows menggunakan DPAPI (Electron safeStorage).
 * Jika safeStorage tidak tersedia (mis. saat uji unit di Node biasa), tandai eksplisit `plain:`.
 */
export function protectLocalString(plain: string, dpapi?: DpapiProvider | null): string {
  if (dpapi && dpapi.isAvailable()) {
    return DPAPI_PREFIX + dpapi.encrypt(plain).toString('base64')
  }
  return PLAIN_TEST_PREFIX + Buffer.from(plain, 'utf8').toString('base64')
}

export function unprotectLocalString(stored: string, dpapi?: DpapiProvider | null): string {
  if (stored.startsWith(DPAPI_PREFIX)) {
    if (!dpapi || !dpapi.isAvailable()) {
      throw new Error('Perlindungan Windows (DPAPI) tidak tersedia untuk membuka draf ini')
    }
    const buf = Buffer.from(stored.slice(DPAPI_PREFIX.length), 'base64')
    return dpapi.decrypt(buf)
  }
  if (stored.startsWith(PLAIN_TEST_PREFIX)) {
    return Buffer.from(stored.slice(PLAIN_TEST_PREFIX.length), 'base64').toString('utf8')
  }
  return stored
}

export interface EncryptedEnvelope {
  v: 1
  alg: 'aes-256-gcm'
  kdf: 'pbkdf2-sha256'
  iterations: number
  salt: string
  iv: string
  tag: string
  data: string
}

const PBKDF2_ITERATIONS = 150_000

/**
 * BK-03: Enkripsi ekspor cadangan menggunakan AES-256-GCM + PBKDF2-SHA256 (pustaka standar Node).
 */
export function encryptPortablePayload(plainJson: string, passphrase: string): string {
  if (!passphrase || passphrase.length < 6) {
    throw new Error('Kata sandi enkripsi minimal 6 karakter')
  }
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const key = pbkdf2Sync(passphrase, salt, PBKDF2_ITERATIONS, 32, 'sha256')
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plainJson, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  const envelope: EncryptedEnvelope = {
    v: 1,
    alg: 'aes-256-gcm',
    kdf: 'pbkdf2-sha256',
    iterations: PBKDF2_ITERATIONS,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64')
  }
  return JSON.stringify(envelope)
}

export function decryptPortablePayload(envelopeJson: string, passphrase: string): string {
  const env = JSON.parse(envelopeJson) as Partial<EncryptedEnvelope>
  if (env.v !== 1 || env.alg !== 'aes-256-gcm' || !env.salt || !env.iv || !env.tag || !env.data) {
    throw new Error('Format file cadangan terenkripsi tidak dikenali')
  }
  const salt = Buffer.from(env.salt, 'base64')
  const iv = Buffer.from(env.iv, 'base64')
  const tag = Buffer.from(env.tag, 'base64')
  const data = Buffer.from(env.data, 'base64')
  const iterations = typeof env.iterations === 'number' && env.iterations >= 10_000 ? env.iterations : PBKDF2_ITERATIONS
  const key = pbkdf2Sync(passphrase, salt, iterations, 32, 'sha256')
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()])
  return decrypted.toString('utf8')
}

export function isEncryptedEnvelope(text: string): boolean {
  try {
    const parsed = JSON.parse(text) as { alg?: string; v?: number }
    return parsed.v === 1 && parsed.alg === 'aes-256-gcm'
  } catch {
    return false
  }
}
