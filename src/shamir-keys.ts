import type { ShamirShare } from '@forgesworn/shamir-core';
import { reconstructSecret, ShamirValidationError, splitSecret } from '@forgesworn/shamir-core';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';
import type { CKShare } from './types.js';

/**
 * Split a 32-byte Content Key into Shamir shares.
 */
export function splitCK(ck: Uint8Array, threshold: number, total: number): CKShare[] {
  if (ck.length !== 32) throw new Error('Content key must be 32 bytes');
  const shares = splitSecret(ck, threshold, total);
  return shares.map((s) => ({ index: s.id, data: s.data }));
}

/**
 * Recover a Content Key using the original threshold from trusted configuration.
 * The index:hexdata format omits this value. Only the first threshold shares are used.
 */
export function reconstructCK(shares: CKShare[], threshold: number): Uint8Array;
/** @deprecated Pass the original threshold. Counting shares cannot detect a short set. */
export function reconstructCK(shares: CKShare[]): Uint8Array;
export function reconstructCK(shares: CKShare[], ...args: [] | [number]): Uint8Array {
  if (!Array.isArray(shares)) throw new ShamirValidationError('CK shares must be an array');
  // Only an omitted argument selects the legacy behaviour. Reject explicit undefined.
  const threshold = args.length === 0 ? shares.length : args[0];
  if (!Number.isSafeInteger(threshold) || threshold < 2 || threshold > 255) {
    throw new ShamirValidationError('Threshold must be an integer in [2, 255]');
  }
  const shamirShares: ShamirShare[] = shares.slice(0, threshold).map((share) => {
    const data = share?.data;
    if (!(data instanceof Uint8Array) || data.length !== 32) {
      throw new ShamirValidationError('CK share data must be 32 bytes');
    }
    return { id: share.index, threshold, data };
  });
  return reconstructSecret(shamirShares, threshold);
}

/**
 * Encode a CK share as "index:hexdata".
 */
export function encodeCKShare(share: CKShare): string {
  return `${share.index}:${bytesToHex(share.data)}`;
}

/**
 * Decode a CK share from "index:hexdata" format.
 */
export function decodeCKShare(encoded: string): CKShare {
  const colonIdx = encoded.indexOf(':');
  if (colonIdx === -1) throw new Error('Invalid CK share: missing colon separator');

  const indexStr = encoded.slice(0, colonIdx);
  const hexStr = encoded.slice(colonIdx + 1);

  if (!/^\d+$/.test(indexStr)) throw new Error('Invalid CK share: bad index');
  const index = parseInt(indexStr, 10);
  if (Number.isNaN(index) || index < 1 || index > 255) throw new Error('Invalid CK share: bad index');

  if (!/^[0-9a-f]+$/.test(hexStr) || hexStr.length % 2 !== 0) {
    throw new Error('Invalid CK share: bad hex data');
  }

  if (hexStr.length !== 64) {
    throw new Error('Invalid CK share: data must be 32 bytes (64 hex chars)');
  }

  return { index, data: hexToBytes(hexStr) };
}
