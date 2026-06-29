import { TrustLevel } from './types.js';

/**
 * Canonical allowlist of selectors and their known-good signatures.
 */
export const CANONICAL_ALLOWLIST: Record<string, string[]> = {
  // ── ERC20 ──────────────────────────────────────────────────────
  '0xa9059cbb': ['transfer(address,uint256)'],
  '0x23b872dd': ['transferFrom(address,address,uint256)'],
  '0x095ea7b3': ['approve(address,uint256)'],
  '0x70a08231': ['balanceOf(address)'],
  '0x313ce567': ['decimals()'],
  '0x06fdde03': ['name()'],
  '0x95d89b41': ['symbol()'],
  '0x18160ddd': ['totalSupply()'],
  '0xdd62ed3e': ['allowance(address,address)'],
  '0x40c10f19': ['mint(address,uint256)'],
  '0x42966c68': ['burn(uint256)'],
  '0x79cc6790': ['burnFrom(address,uint256)'],

  // ── ERC721 ─────────────────────────────────────────────────────
  '0x42842e0e': ['safeTransferFrom(address,address,uint256)'],
  '0xb88d4fde': ['safeTransferFrom(address,address,uint256,bytes)'],
  '0xa22cb465': ['setApprovalForAll(address,bool)'],
  '0x081812fc': ['ownerOf(uint256)'],
  '0x6352211e': ['ownerOf(uint256)'],
  '0x2f745c59': ['tokenOfOwnerByIndex(address,uint256)'],
  '0x5b5e139f': ['tokenURI(uint256)'],

  // ── ERC1155 ────────────────────────────────────────────────────
  '0xf242432a': ['safeTransferFrom(address,address,uint256,uint256,bytes)'],
  '0x2eb2c2d6': ['safeBatchTransferFrom(address,address,uint256[],uint256[],bytes)'],
  '0x00fdd58e': ['balanceOf(address,uint256)'],
  '0x4e1273f4': ['balanceOfBatch(address[],uint256[])'],
  '0xe985e9c5': ['isApprovedForAll(address,address)'],

  // ── WETH ───────────────────────────────────────────────────────
  '0xd0e30db0': ['deposit()'],
  '0x2e1a7d4d': ['withdraw(uint256)'],

  // ── Multicall ──────────────────────────────────────────────────
  '0x252dba42': ['aggregate3(tuple[])'],
  '0xce3bc7a3': ['tryAggregate(bool,tuple[])'],
  '0xbce38bd7': ['aggregate(tuple[])'],
  '0x24856bc3': ['multicall(bytes[])'],
  '0x5ae401dc': ['multicall(bytes[])'],
  '0x1fad948c': ['multicall(bytes[],bool)'],
  '0x0f28cfac': ['multicall2(bytes[])'],

  // ── Permit2 ────────────────────────────────────────────────────
  '0x875f17f8': ['permit(address,tuple,bytes)'],
  '0x2b67b570': ['permitTransferFrom(tuple,tuple,address,bytes)'],
  '0xedd9444b': ['permitWitnessTransferFrom(tuple,tuple,address,bytes,bytes,uint256)'],
  '0x36c78516': ['transferFrom2(tuple,tuple,address)'],
  '0xb19e0a4d': ['batchPermit(tuple[],bytes)'],
  '0x6b3c26a7': ['batchTransferFrom(tuple[],tuple[],address)'],
};

/**
 * Known collision-prone selectors.
 */
export const KNOWN_COLLISIONS: Record<string, string[]> = {
  '0x095ea7b3': ['approve(address,uint256)'],
  '0x23b872dd': ['transferFrom(address,address,uint256)'],
  '0x70a08231': ['balanceOf(address)'],
  '0xa22cb465': ['setApprovalForAll(address,bool)'],
  '0x06fdde03': ['name()'],
  '0x95d89b41': ['symbol()'],
  '0x313ce567': ['decimals()'],
};

/**
 * Determine whether a signature is canonical (i.e. listed in the allowlist).
 */
export function isCanonicalSignature(selector: string, signature: string): boolean {
  const sig = selector.toLowerCase();
  const entries = CANONICAL_ALLOWLIST[sig];
  if (!entries) return false;
  return entries.some((e) => e === signature);
}

/**
 * Compute a TrustLevel for a given signature from a registry entry.
 *
 * - CANONICAL: present in the allowlist and matches exactly.
 * - HIGH: 3+ independent sources report the same signature.
 * - MEDIUM: 2 independent sources.
 * - LOW: 1 source.
 * - UNKNOWN: no sources.
 */
export function computeTrust(
  selector: string,
  signature: string,
  sourceCount: number,
): TrustLevel {
  if (isCanonicalSignature(selector, signature)) {
    return TrustLevel.CANONICAL;
  }
  if (sourceCount >= 3) {
    return TrustLevel.HIGH;
  }
  if (sourceCount === 2) {
    return TrustLevel.MEDIUM;
  }
  if (sourceCount === 1) {
    return TrustLevel.LOW;
  }
  return TrustLevel.UNKNOWN;
}
