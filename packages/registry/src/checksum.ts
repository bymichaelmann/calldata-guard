/**
 * Checksum utilities for the registry dataset.
 *
 * Produces a SHA-256 hash of the canonical JSON representation of a dataset,
 * enabling reproducibility verification.
 */

import { createHash } from 'crypto';

/**
 * Compute the canonical JSON string for a given value.
 *
 * "Canonical" means:
 * - Keys are sorted alphabetically.
 * - No extra whitespace (compact JSON).
 * - Deterministic output across platforms.
 *
 * @param obj  The value to serialise.
 * @returns    Compact, deterministically-ordered JSON string.
 */
export function canonicalJson(obj: unknown): string {
  return JSON.stringify(obj, Object.keys(obj as object).sort(), 0);
}

/**
 * Compute the SHA-256 hex digest of the canonical JSON representation.
 *
 * @param dataset  The dataset object (or any serialisable value).
 * @returns        Lowercase hex-encoded SHA-256 digest.
 */
export function computeChecksum(dataset: unknown): string {
  const json = canonicalJson(dataset);
  return createHash('sha256').update(json, 'utf-8').digest('hex');
}

/**
 * Verify that a dataset's checksum matches its content.
 *
 * @param dataset   The dataset with a .checksum field.
 * @returns         True if the checksum is valid.
 */
export function verifyChecksum(dataset: { checksum: string; [key: string]: unknown }): boolean {
  // Temporarily strip the checksum field so we hash the rest
  const { checksum, ...rest } = dataset;
  const expected = computeChecksum(rest);
  return expected === checksum;
}

/**
 * Produce a short summary checksum (first 16 hex chars) for display purposes.
 */
export function shortChecksum(dataset: unknown): string {
  return computeChecksum(dataset).slice(0, 16);
}
