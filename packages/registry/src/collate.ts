/**
 * Collation engine: groups raw entries by selector, deduplicates, merges
 * provenance, and assigns trust levels.
 */

import type { RegistryEntry, RegistryEntrySignature, Provenance, TrustLevel } from './types.js';

// ---------------------------------------------------------------------------
// Canonical standards allowlist (high-trust seeds)
// ---------------------------------------------------------------------------

/**
 * Seed set of canonical standard signatures. These are well-known EIP/ERC
 * signatures that should always be trusted. Extended over time.
 */
export const CANONICAL_STANDARDS: Set<string> = new Set([
  // ERC-20
  'transfer(address,uint256)',
  'transferFrom(address,address,uint256)',
  'approve(address,uint256)',
  'allowance(address,address)',
  'balanceOf(address)',
  'totalSupply()',
  'name()',
  'symbol()',
  'decimals()',
  // ERC-721
  'safeTransferFrom(address,address,uint256)',
  'safeTransferFrom(address,address,uint256,bytes)',
  'transferFrom(address,address,uint256)',
  'approve(address,uint256)',
  'setApprovalForAll(address,bool)',
  'getApproved(uint256)',
  'isApprovedForAll(address,address)',
  'ownerOf(uint256)',
  'balanceOf(address)',
  // ERC-1155
  'safeTransferFrom(address,address,uint256,uint256,bytes)',
  'safeBatchTransferFrom(address,address,uint256[],uint256[],bytes)',
  'setApprovalForAll(address,bool)',
  'isApprovedForAll(address,address)',
  'balanceOf(address,uint256)',
  'balanceOfBatch(address[],uint256[])',
  // Uniswap V2
  'swap(uint256,uint256,address,bytes)',
  'addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256)',
  'removeLiquidity(address,address,uint256,uint256,uint256,address,uint256)',
  // WETH
  'deposit()',
  'withdraw(uint256)',
  // Permit2
  'permit(address,address,uint256,uint256,uint256,bytes)',
  'permit2(address,(address,uint160,uint48,uint48),address,bytes)',
  // Multicall
  'aggregate((address,bytes)[])',
  'tryAggregate(bool,(address,bytes)[])',
  // ERC-20 events
  'Transfer(address,address,uint256)',
  'Approval(address,address,uint256)',
  // ERC-721 events
  'Transfer(address,address,uint256)',
  'Approval(address,address,uint256)',
  'ApprovalForAll(address,address,bool)',
  // ERC-1155 events
  'TransferSingle(address,address,address,uint256,uint256)',
  'TransferBatch(address,address,address,uint256[],uint256[])',
  'ApprovalForAll(address,address,bool)',
  'URI(string,uint256)',
]);

// ---------------------------------------------------------------------------
// Trust assignment
// ---------------------------------------------------------------------------

/**
 * Determine trust level for a signature based on how many independent sources
 * contributed it and whether it matches a canonical standard.
 *
 * @param signature     The normalised signature string.
 * @param sourceCount   Number of independent sources that reported this signature.
 * @param totalSources  Total number of sources in the pipeline.
 * @returns             Assigned trust level.
 */
export function assignTrust(
  signature: string,
  sourceCount: number,
  totalSources: number,
): TrustLevel {
  // Canonical standards are always highest trust
  if (CANONICAL_STANDARDS.has(signature)) {
    return 'canonical';
  }

  // Confirmed by 2+ independent sources -> verified
  if (sourceCount >= 2) {
    return 'verified';
  }

  // Present in at least one source -> community
  if (sourceCount >= 1) {
    return 'community';
  }

  // Fallback (shouldn't normally reach here)
  return 'unverified';
}

// ---------------------------------------------------------------------------
// Collation
// ---------------------------------------------------------------------------

/**
 * Raw collation input: a signature string with its provenances.
 */
export interface RawSigInput {
  signature: string;
  source: string;
  commit?: string;
}

/**
 * Collate raw entries from multiple sources into the canonical registry format.
 *
 * Steps:
 * 1. Group signatures by selector (for functions) or topic0 (for events).
 * 2. Within each group, deduplicate by canonical signature form.
 * 3. Merge provenance sources for each unique signature.
 * 4. Assign trust levels.
 * 5. Detect collision sets.
 * 6. Compute best guess per entry.
 *
 * @param functionEntries  Raw function entries from 4bytes and other sources.
 * @param eventEntries     Raw event entries from topic0 and other sources.
 * @param sourceCount      Total number of sources used (for trust scoring).
 * @param sourceCommits    Map of source name -> commit hash.
 * @returns                Map of selector -> RegistryEntry.
 */
export function collate(
  functionEntries: Map<string, RawSigInput[]>,
  eventEntries: Map<string, RawSigInput[]>,
  sourceCount: number,
  sourceCommits: Record<string, string | undefined>,
): Record<string, RegistryEntry> {
  const entries: Record<string, RegistryEntry> = {};

  // Collate functions
  for (const [selector, sigs] of functionEntries) {
    const entry = collateGroup(selector, sigs, 'function', sourceCount);
    entries[selector] = entry;
  }

  // Collate events (by topic0)
  for (const [selector, sigs] of eventEntries) {
    const entry = collateGroup(selector, sigs, 'event', sourceCount);
    entries[selector] = entry;
  }

  return entries;
}

/**
 * Collate a single selector group into a RegistryEntry.
 */
function collateGroup(
  selector: string,
  rawSignatures: RawSigInput[],
  type: 'function' | 'event',
  totalSources: number,
): RegistryEntry {
  // Step 1: Deduplicate by canonical signature
  const sigMap = new Map<string, RegistryEntrySignature>();

  for (const raw of rawSignatures) {
    const canonical = raw.signature; // already normalized upstream
    const existing = sigMap.get(canonical);

    if (existing) {
      // Merge provenance: add source if not already present
      const hasSource = existing.provenance.some(p => p.source === raw.source);
      if (!hasSource) {
        existing.provenance.push({ source: raw.source, commit: raw.commit });
      }
    } else {
      sigMap.set(canonical, {
        signature: raw.signature,
        canonicalSignature: canonical,
        provenance: [{ source: raw.source, commit: raw.commit }],
        trust: 'unverified', // assigned below
        inCollisionSet: false,
      });
    }
  }

  // Step 2: Assign trust levels
  const signatures = Array.from(sigMap.values());
  for (const sig of signatures) {
    sig.trust = assignTrust(sig.canonicalSignature, sig.provenance.length, totalSources);
  }

  // Step 3: Detect collisions
  const isCollision = signatures.length > 1;
  for (const sig of signatures) {
    sig.inCollisionSet = isCollision;
  }

  // Step 4: Determine best trust
  const trustRank: TrustLevel[] = ['canonical', 'verified', 'community', 'unverified'];
  let bestTrust: TrustLevel = 'unverified';
  let bestSignature: string | undefined;

  for (const level of trustRank) {
    const atLevel = signatures.filter(s => s.trust === level);
    if (atLevel.length === 1) {
      bestTrust = level;
      bestSignature = atLevel[0].canonicalSignature;
      break;
    } else if (atLevel.length > 1) {
      // Multiple at same level — ambiguous; leave bestSignature undefined
      bestTrust = level;
      bestSignature = undefined;
      break;
    }
  }

  return {
    selector,
    signatures,
    isCollision,
    bestTrust,
    bestSignature,
    type,
  };
}

/**
 * Build a group map from an array of raw entries.
 * Keys are selectors (hex strings with no 0x prefix), values are arrays of RawSigInput.
 */
export function buildGroupMap(
  entries: Array<{ selector: string; signature: string; source: string; commit?: string }>,
): Map<string, RawSigInput[]> {
  const map = new Map<string, RawSigInput[]>();

  for (const entry of entries) {
    const cleanSelector = entry.selector.startsWith('0x') ? entry.selector.slice(2).toLowerCase() : entry.selector.toLowerCase();
    if (!map.has(cleanSelector)) {
      map.set(cleanSelector, []);
    }
    map.get(cleanSelector)!.push({
      signature: entry.signature,
      source: entry.source,
      commit: entry.commit,
    });
  }

  return map;
}
