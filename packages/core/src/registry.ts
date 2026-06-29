import { readFileSync } from 'fs';

/**
 * A single signature entry in the registry.
 */
export interface RegistryEntryData {
  signatures: Array<{
    sig: string;
    sources: string[];
    trust: string;
  }>;
  collides: boolean;
}

/**
 * Registry is a Map from 4-byte selector hex -> RegistryEntryData.
 */
export type Registry = Map<string, RegistryEntryData>;

/**
 * Load a registry JSON file from disk and return it as a Map.
 *
 * Expected JSON format:
 * {
 *   "selectors": {
 *     "0xa9059cbb": {
 *       "signatures": [
 *         { "sig": "transfer(address,uint256)", "sources": ["etherscan", "4byte"], "trust": "canonical" }
 *       ],
 *       "collides": false
 *     }
 *   },
 *   "metadata": { "builtAt": "...", "sources": [...], "totalSelectors": 123, ... }
 * }
 */
export function loadRegistry(filePath: string): Registry {
  let raw: string;
  try {
    raw = readFileSync(filePath, 'utf-8');
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Cannot read registry file "${filePath}": ${msg}`);
  }

  let parsed: { selectors?: Record<string, RegistryEntryData> };
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`Invalid JSON in registry file "${filePath}".`);
  }

  if (!parsed.selectors || typeof parsed.selectors !== 'object') {
    throw new Error(`Registry file "${filePath}" is missing the "selectors" key.`);
  }

  const map: Registry = new Map();

  for (const [selector, entry] of Object.entries(parsed.selectors)) {
    const normalised = selector.toLowerCase().startsWith('0x')
      ? selector.toLowerCase()
      : `0x${selector.toLowerCase()}`;

    if (!entry || typeof entry !== 'object') {
      continue;
    }

    const signatures = Array.isArray(entry.signatures) ? entry.signatures : [];
    const collides = !!entry.collides;

    map.set(normalised, { signatures, collides });
  }

  return map;
}

/**
 * Create an empty registry Map.
 */
export function createRegistry(): Registry {
  return new Map();
}
