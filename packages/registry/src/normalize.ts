/**
 * Normalisation utilities for EVM signatures.
 *
 * - computeSelector(sig) → 4-byte hex selector (keccak256 first 4 bytes)
 * - computeTopic0(sig) → 32-byte topic0 hash (keccak256 full)
 * - normalizeSignature(sig) → canonical whitespace-stripped form
 */

import { keccak256, toUtf8Bytes } from 'ethers';

/**
 * Compute the 4-byte function selector for a given signature string.
 *
 * The selector is the first 4 bytes of keccak256(signature).
 *
 * @param signature  Human-readable signature, e.g. "transfer(address,uint256)"
 * @returns          Hex string with 0x prefix, 10 chars total (0x + 8 hex chars)
 */
export function computeSelector(signature: string): string {
  const normalised = normalizeSignature(signature);
  const hash = keccak256(toUtf8Bytes(normalised));
  // First 4 bytes = 8 hex chars + 0x prefix = 10 chars
  return hash.slice(0, 10);
}

/**
 * Compute the 32-byte event topic0 hash for a given signature string.
 *
 * @param signature  Human-readable event signature, e.g. "Transfer(address,address,uint256)"
 * @returns          Full keccak256 hash as 0x-prefixed hex string (66 chars)
 */
export function computeTopic0(signature: string): string {
  const normalised = normalizeSignature(signature);
  return keccak256(toUtf8Bytes(normalised));
}

/**
 * Normalize a signature to its canonical form:
 *
 * 1. Trim leading/trailing whitespace
 * 2. Collapse internal whitespace to single spaces
 * 3. Strip spaces after commas and around parentheses
 * 4. Lowercase the function/keyword name
 *
 * Example:
 *   "  Transfer ( address , uint256 ) " -> "Transfer(address,uint256)"
 *
 * @param signature  Raw signature string
 * @returns          Normalised canonical signature
 */
export function normalizeSignature(signature: string): string {
  let s = signature.trim();

  // Collapse all whitespace runs to single spaces
  s = s.replace(/\s+/g, ' ');

  // Remove space after opening paren
  s = s.replace(/\(\s+/g, '(');
  // Remove space before closing paren
  s = s.replace(/\s+\)/g, ')');
  // Remove spaces around commas
  s = s.replace(/\s*,\s*/g, ',');
  // Remove space before opening paren (function name spacing)
  s = s.replace(/\s+\(/g, '(');

  return s;
}

/**
 * Extract the base function/event name from a signature.
 * E.g. "transfer(address,uint256)" -> "transfer"
 */
export function extractName(signature: string): string {
  const parenIdx = signature.indexOf('(');
  if (parenIdx === -1) return signature.trim();
  return signature.slice(0, parenIdx).trim();
}

/**
 * Extract the parameter types portion from a signature.
 * E.g. "transfer(address,uint256)" -> "address,uint256"
 */
export function extractParams(signature: string): string {
  const start = signature.indexOf('(');
  const end = signature.lastIndexOf(')');
  if (start === -1 || end === -1 || end <= start) return '';
  return signature.slice(start + 1, end);
}
