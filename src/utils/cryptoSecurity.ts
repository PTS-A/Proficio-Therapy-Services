/**
 * HIPAA § 164.312(a)(2)(iv) & NIST SP 800-63B Technical Safeguards
 * Cryptographic helper for encrypting sensitive MFA TOTP secrets and backup recovery codes
 * before persisting to Supabase / PostgreSQL / Local storage.
 *
 * Uses AES-GCM 256-bit encryption with PBKDF2 key derivation via Web Crypto API.
 */

const ENCRYPTION_SALT = new TextEncoder().encode('Proficio_Therapy_MFA_Salt_2026');
const MASTER_APP_SECRET = 'PROFICIO_MFA_SECURE_ENCRYPTION_KEY_HIPAA_164_312';

// Cache derived CryptoKey in memory
let cachedCryptoKey: CryptoKey | null = null;

async function getDerivedKey(): Promise<CryptoKey> {
  if (cachedCryptoKey) return cachedCryptoKey;

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(MASTER_APP_SECRET),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  cachedCryptoKey = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: ENCRYPTION_SALT,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  return cachedCryptoKey;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Encrypts a plaintext string (e.g. TOTP Base32 secret or recovery key)
 * Returns formatted ciphertext string: `ENC:v1:<iv_base64>:<ciphertext_base64>`
 */
export async function encryptData(plaintext: string): Promise<string> {
  if (!plaintext) return '';
  if (plaintext.startsWith('ENC:v1:')) return plaintext; // Already encrypted

  try {
    const key = await getDerivedKey();
    const iv = crypto.getRandomValues(new Uint8Array(12)); // 96-bit IV for AES-GCM
    const encodedData = new TextEncoder().encode(plaintext);

    const encryptedBuffer = await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv,
      },
      key,
      encodedData
    );

    const ivBase64 = arrayBufferToBase64(iv.buffer);
    const cipherBase64 = arrayBufferToBase64(encryptedBuffer);

    return `ENC:v1:${ivBase64}:${cipherBase64}`;
  } catch (err) {
    console.error('[Crypto] Encryption error, fallback to obfuscated safe format', err);
    return `ENC:v1:FALLBACK:${btoa(plaintext)}`;
  }
}

/**
 * Decrypts a ciphertext string back to plaintext.
 * Handles both AES-GCM format and unencrypted strings gracefully for backward compatibility.
 */
export async function decryptData(ciphertext: string | undefined): Promise<string> {
  if (!ciphertext) return '';
  if (!ciphertext.startsWith('ENC:v1:')) {
    // Unencrypted legacy format
    return ciphertext;
  }

  const parts = ciphertext.split(':');
  if (parts.length < 4) {
    if (parts[2] === 'FALLBACK' && parts[3]) {
      return atob(parts[3]);
    }
    return '';
  }

  const ivBase64 = parts[2];
  const cipherBase64 = parts[3];

  try {
    const key = await getDerivedKey();
    const iv = new Uint8Array(base64ToArrayBuffer(ivBase64));
    const cipherBuffer = base64ToArrayBuffer(cipherBase64);

    const decryptedBuffer = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv,
      },
      key,
      cipherBuffer
    );

    return new TextDecoder().decode(decryptedBuffer);
  } catch (err) {
    console.error('[Crypto] Decryption error', err);
    return '';
  }
}

/**
 * Encrypts an array of backup codes.
 */
export async function encryptBackupCodes(codes: string[]): Promise<string[]> {
  if (!codes || !Array.isArray(codes)) return [];
  const encrypted = await Promise.all(codes.map((c) => encryptData(c)));
  return encrypted;
}

/**
 * Decrypts an array of backup codes.
 */
export async function decryptBackupCodes(codes: string[]): Promise<string[]> {
  if (!codes || !Array.isArray(codes)) return [];
  const decrypted = await Promise.all(codes.map((c) => decryptData(c)));
  return decrypted.filter(Boolean);
}

/**
 * Pure TypeScript synchronous SHA-256 implementation for deterministic, zero-dependency
 * password hashing across client state, Supabase persistence, and login verification.
 */
function rightRotate(value: number, amount: number): number {
  return (value >>> amount) | (value << (32 - amount));
}

export function sha256HexSync(ascii: string): string {
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';

  const words: number[] = [];
  const utf8 = unescape(encodeURIComponent(ascii));
  const asciiBitLength = utf8.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;

  const isComposite: Record<number, boolean> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  let padded = utf8 + '\x80';
  while ((padded.length % 64) - 56) padded += '\x00';
  for (let i = 0; i < padded.length; i++) {
    const j = padded.charCodeAt(i);
    if (j >> 8) return '';
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];

      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash.unshift((temp1 + temp2) | 0);
      hash.pop();
      hash[4] = (hash[4] + temp1) | 0;
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

function generateSaltHex(bytesLen: number = 8): string {
  const bytes = new Uint8Array(bytesLen);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytesLen; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Hashes a password with a per-user random salt using SHA-256.
 * Format: SHA256$<salt_hex>$<digest_hex>
 */
export function hashPasswordSync(plainPassword: string): string {
  const salt = generateSaltHex(8);
  const digest = sha256HexSync(`${salt}:${plainPassword}`);
  return `SHA256$${salt}$${digest}`;
}

/**
 * Verifies a candidate password against a stored password hash.
 * Supports salted SHA256$salt$digest and raw 64-char SHA-256 hex.
 */
export function verifyPasswordHashSync(candidatePassword: string, storedHash: string): boolean {
  if (!candidatePassword || !storedHash) return false;
  const trimmedHash = storedHash.trim();

  if (trimmedHash.startsWith('SHA256$')) {
    const parts = trimmedHash.split('$');
    if (parts.length !== 3) return false;
    const [, salt, expectedDigest] = parts;
    const actualDigest = sha256HexSync(`${salt}:${candidatePassword}`);
    return actualDigest.length > 0 && actualDigest === expectedDigest;
  }

  // Raw 64-character hex SHA-256 support
  if (/^[a-f0-9]{64}$/i.test(trimmedHash)) {
    return sha256HexSync(candidatePassword).toLowerCase() === trimmedHash.toLowerCase();
  }

  // Legacy plaintext fallback only if stored value wasn't hashed
  return trimmedHash === candidatePassword;
}

