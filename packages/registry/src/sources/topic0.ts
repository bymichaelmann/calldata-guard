/**
 * Fetcher for otterscan/topic0 (event signatures).
 *
 * Clones the repository with --depth=1 and parses JSON data files to extract
 * event topic0 hashes from human-readable event signatures.
 */

import { execSync } from 'child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const REPO_URL = 'https://github.com/otterscan/topic0.git';
const DATA_DIR = 'data';

export interface Topic0RawEntry {
  /** The 32-byte topic0 hash (no 0x prefix, 64 hex chars). */
  hash: string;
  /** The human-readable event signature, e.g. "Transfer(address,address,uint256)". */
  signature: string;
}

/**
 * Fetch event signatures from otterscan/topic0.
 *
 * The repo stores event signatures as JSON files in a data/ directory.
 * Each file maps topic0 hashes to signature strings.
 *
 * @param workDir  Temporary directory to clone into.
 * @returns        Array of raw {hash, signature} entries.
 */
export function fetchTopic0(workDir?: string): Topic0RawEntry[] {
  const cloneDir = workDir ?? join(tmpdir(), 'topic0-clone');
  const dataDir = join(cloneDir, DATA_DIR);

  // Clean up any stale clone
  if (existsSync(cloneDir)) {
    rmSync(cloneDir, { recursive: true, force: true });
  }

  mkdirSync(cloneDir, { recursive: true });

  const cloneCmd = `git clone --depth=1 ${REPO_URL} ${cloneDir}`;
  execSync(cloneCmd, { stdio: 'pipe', timeout: 120_000 });

  if (!existsSync(dataDir)) {
    console.warn(`[topic0] data/ directory not found at ${dataDir}; returning empty set`);
    return [];
  }

  const entries: Topic0RawEntry[] = [];

  // Read all JSON files in the data directory
  const files = execSync(`find ${dataDir} -name '*.json' -type f`, { encoding: 'utf-8', stdio: 'pipe' })
    .trim()
    .split('\n')
    .filter(Boolean);

  for (const filePath of files) {
    try {
      const raw = readFileSync(filePath, 'utf-8');
      const json = JSON.parse(raw);

      // The JSON is typically { "0xhash": "signature", ... } or an array
      if (typeof json === 'object' && !Array.isArray(json)) {
        for (const [key, value] of Object.entries(json)) {
          if (typeof value !== 'string') continue;
          let hash = key.trim().toLowerCase();
          if (hash.startsWith('0x')) hash = hash.slice(2);
          if (hash.length !== 64) continue; // not a valid topic0
          entries.push({ hash, signature: value });
        }
      } else if (Array.isArray(json)) {
        // Array format: [{ "hash": "...", "signature": "..." }, ...]
        for (const item of json) {
          if (!item.hash || !item.signature) continue;
          let hash = String(item.hash).trim().toLowerCase();
          if (hash.startsWith('0x')) hash = hash.slice(2);
          if (hash.length !== 64) continue;
          entries.push({ hash, signature: String(item.signature) });
        }
      }
    } catch {
      // Skip unparseable files
      console.warn(`[topic0] Skipping unparseable file: ${filePath}`);
    }
  }

  console.log(`[topic0] Fetched ${entries.length} entries from otterscan/topic0`);
  return entries;
}

/**
 * Get the HEAD commit hash of the cloned topic0 repo.
 */
export function getTopic0Commit(cloneDir: string): string | undefined {
  try {
    return execSync(`git -C ${cloneDir} rev-parse HEAD`, { encoding: 'utf-8', stdio: 'pipe' }).trim();
  } catch {
    return undefined;
  }
}
