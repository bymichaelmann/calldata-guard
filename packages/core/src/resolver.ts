import {
  type Candidate,
  type Warning,
  WarningType,
  TrustLevel,
} from './types.js';
import { type Registry, type RegistryEntryData } from './registry.js';
import { isCanonicalSignature, computeTrust } from './trust.js';

/**
 * Resolve a 4-byte selector against a registry and return candidates
 * with trust scoring.
 *
 * Returns an empty array if the selector is not found.
 */
export function resolveSelector(
  selector: string,
  registry: Registry,
): Candidate[] {
  const sel = selector.toLowerCase();
  const entry: RegistryEntryData | undefined = registry.get(sel);

  if (!entry || !entry.signatures || entry.signatures.length === 0) {
    return [];
  }

  const candidates: Candidate[] = entry.signatures.map((sig) => {
    const sourceCount = sig.sources ? sig.sources.length : 0;
    const canonical = isCanonicalSignature(sel, sig.sig);
    const trust = canonical
      ? TrustLevel.CANONICAL
      : computeTrust(sel, sig.sig, sourceCount);

    return {
      signature: sig.sig,
      selector: sel,
      provenance: sig.sources ?? [],
      trust,
      isCanonical: canonical,
    };
  });

  // Sort: canonical first, then by trust rank, then by source count
  const trustRank: Record<string, number> = {
    [TrustLevel.CANONICAL]: 0,
    [TrustLevel.HIGH]: 1,
    [TrustLevel.MEDIUM]: 2,
    [TrustLevel.LOW]: 3,
    [TrustLevel.UNKNOWN]: 4,
  };

  candidates.sort((a, b) => {
    const rankA = trustRank[a.trust] ?? 99;
    const rankB = trustRank[b.trust] ?? 99;
    if (rankA !== rankB) return rankA - rankB;
    return b.provenance.length - a.provenance.length;
  });

  return candidates;
}

/**
 * Returns true if there are multiple distinct signatures for the selector.
 */
export function hasCollision(candidates: Candidate[]): boolean {
  if (candidates.length <= 1) return false;

  const uniqueSignatures = new Set(candidates.map((c) => c.signature));
  return uniqueSignatures.size > 1;
}

/**
 * Returns true if any candidate signature appears to be deliberately planted
 * to cause confusion. Heuristic: a LOW or UNKNOWN trust candidate exists
 * alongside a CANONICAL or HIGH trust one.
 */
export function isPossiblyPoisoned(candidates: Candidate[]): boolean {
  if (candidates.length <= 1) return false;

  const hasHigh = candidates.some(
    (c) => c.trust === TrustLevel.CANONICAL || c.trust === TrustLevel.HIGH,
  );
  const hasLow = candidates.some(
    (c) => c.trust === TrustLevel.LOW || c.trust === TrustLevel.UNKNOWN,
  );

  return hasHigh && hasLow;
}

/**
 * Generate human-readable warnings for a selector and its candidates.
 */
export function generateWarnings(
  selector: string,
  candidates: Candidate[],
): Warning[] {
  const warnings: Warning[] = [];

  if (candidates.length === 0) {
    warnings.push({
      type: WarningType.UNKNOWN_SELECTOR,
      message: `Unknown selector: ${selector}. No matching signatures found in the registry.`,
      severity: 'warning',
    });
    return warnings;
  }

  if (hasCollision(candidates)) {
    const sigs = [...new Set(candidates.map((c) => c.signature))];
    warnings.push({
      type: WarningType.SIGNATURE_AMBIGUOUS,
      message: `Signature collision for selector ${selector}. ${sigs.length} possible signatures: ${sigs.join(', ')}`,
      severity: 'warning',
    });
  }

  if (isPossiblyPoisoned(candidates)) {
    warnings.push({
      type: WarningType.POSSIBLE_POISONING,
      message: `Possible signature poisoning detected for ${selector}. Low-trust signatures found alongside authoritative ones.`,
      severity: 'critical',
    });
  }

  return warnings;
}

/**
 * Return the single best candidate, or null if there are no candidates.
 * Prefers canonical signatures, then highest trust, then most sources.
 */
export function bestGuess(candidates: Candidate[]): Candidate | null {
  if (candidates.length === 0) return null;

  // Already sorted by resolveSelector: canonical first, then by trust rank, then by source count
  return candidates[0];
}
