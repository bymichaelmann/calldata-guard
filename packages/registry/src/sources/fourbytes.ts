/**
 * Fetcher for ethereum-lists/4bytes (function signatures).
 *
 * Clones the repository with --depth=1 and parses signatures.csv to extract
 * function signature → 4-byte selector mappings.
 */

import { execSync } from 'child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const REPO_URL = 'https://github.com/ethereum-lists/4bytes.git';
const SIGNATURES_FILE = 'signatures.csv';

export interface FourBytesRawEntry {
  /** The 4-byte hex selector (no 0x prefix). */
  hex: string;
  /** The human-readable function signature, e.g. "transfer(address,uint256)". */
  signature: string;
}

/**
 * Fetch function signatures from ethereum-lists/4bytes.
 *
 * @param workDir  Temporary directory to clone into. If empty, uses os.tmpdir().
 * @param ref      Git ref to checkout (default: empty = default branch HEAD).
 * @returns        Array of raw {hex, signature} entries.
 */
export function fetchFourBytes(workDir?: string, ref?: string): FourBytesRawEntry[] {
  const cloneDir = workDir ?? join(tmpdir(), '4bytes-clone');
  const sigFile = join(cloneDir, SIGNATURES_FILE);

  // Clean up any stale clone
  if (existsSync(cloneDir)) {
    rmSync(cloneDir, { recursive: true, force: true });
  }

  mkdirSync(cloneDir, { recursive: true });

  const cloneCmd = `git clone --depth=1 ${REPO_URL} ${cloneDir}`;
  execSync(cloneCmd, { stdio: 'pipe', timeout: 120_000 });

  // Optionally checkout a specific ref
  if (ref) {
    execSync(`git -C ${cloneDir} checkout ${ref}`, { stdio: 'pipe', timeout: 30_000 });
  }

  if (!existsSync(sigFile)) {
    console.warn(`[fourbytes] signatures.csv not found at ${sigFile}; returning empty set`);
    return [];
  }

  const raw = readFileSync(sigFile, 'utf-8');
  const lines = raw.split('\n');
  const entries: FourBytesRawEntry[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // CSV format (no header? often just "hex,signature" lines)
    const commaIdx = trimmed.indexOf(',');
    if (commaIdx === -1) continue;

    const hex = trimmed.slice(0, commaIdx).trim().toLowerCase();
    // Remove 0x prefix if present
    const cleanHex = hex.startsWith('0x') ? hex.slice(2) : hex;
    const signature = trimmed.slice(commaIdx + 1).trim();

    if (!cleanHex || !signature) continue;
    if (cleanHex.length !== 8) continue; // not a valid 4-byte selector

    entries.push({ hex: cleanHex, signature });
  }

  console.log(`[fourbytes] Fetched ${entries.length} entries from ethereum-lists/4bytes`);
  return entries;
}

/**
 * Get the HEAD commit hash of the cloned 4bytes repo.
 */
export function getFourBytesCommit(cloneDir: string): string | undefined {
  try {
    return execSync(`git -C ${cloneDir} rev-parse HEAD`, { encoding: 'utf-8', stdio: 'pipe' }).trim();
  } catch {
    return undefined;
  }
}
