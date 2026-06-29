import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

export interface Candidate {
  signature: string;
  selector: string;
  trust: 'high' | 'medium' | 'low';
  sources: string[];
  sourceCount: number;
}

export interface CollisionSet {
  selector: string;
  candidates: Candidate[];
}

export interface RegistryEntry {
  selector: string;
  signature: string;
  trust: 'high' | 'medium' | 'low';
  sources: string[];
}

export interface AuditReport {
  totalSignatures: number;
  totalSelectors: number;
  collisionSets: number;
  totalSources: string[];
  signaturesPerSource: Record<string, number>;
  poisonedSelectors: Array<{
    selector: string;
    canonicalCount: number;
    lowTrustCount: number;
    signatures: string[];
  }>;
  topCollisions: Array<{
    selector: string;
    candidateCount: number;
  }>;
}

export class Registry {
  private entries: RegistryEntry[] = [];
  private loaded = false;

  async load(): Promise<void> {
    if (this.loaded) return;

    const paths = [
      resolve(process.cwd(), 'registry/v1/registry.json'),
      resolve(process.cwd(), 'packages/cli/src/registry.json'),
      resolve(process.cwd(), 'registry.json'),
    ];

    for (const p of paths) {
      if (existsSync(p)) {
        const raw = readFileSync(p, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && 'selectors' in parsed) {
          // Dict format: { selectors: { '0x...': { signatures: [...], collides: bool } }, metadata: {...} }
          this.entries = this.deduplicateEntries(this.parseRegistryDict(parsed));
        } else {
          // Flat array format
          this.entries = this.deduplicateEntries(parsed as RegistryEntry[]);
        }
        this.loaded = true;
        return;
      }
    }

    this.entries = this.deduplicateEntries(this.getBuiltInRegistry());
    this.loaded = true;
  }

  resolveSelector(selector: string): Candidate[] {
    const normalized = selector.toLowerCase();
    return this.entries
      .filter((e) => e.selector.toLowerCase() === normalized)
      .map((e) => ({
        signature: e.signature,
        selector: e.selector,
        trust: e.trust,
        sources: e.sources,
        sourceCount: e.sources.length,
      }));
  }

  detectCollision(selector: string): CollisionSet | null {
    const candidates = this.resolveSelector(selector);
    if (candidates.length <= 1) return null;
    return { selector, candidates };
  }

  listCollisionSets(): CollisionSet[] {
    const selectors = new Map<string, Candidate[]>();
    for (const e of this.entries) {
      const sel = e.selector.toLowerCase();
      if (!selectors.has(sel)) selectors.set(sel, []);
      selectors.get(sel)!.push({
        signature: e.signature,
        selector: e.selector,
        trust: e.trust,
        sources: e.sources,
        sourceCount: e.sources.length,
      });
    }
    const collisions: CollisionSet[] = [];
    for (const [selector, candidates] of selectors) {
      if (candidates.length > 1) {
        collisions.push({ selector, candidates });
      }
    }
    return collisions;
  }

  generateAuditReport(): AuditReport {
    const selectors = new Map<string, Candidate[]>();
    const sourcesSet = new Set<string>();
    const sourceCounts: Record<string, number> = {};

    for (const e of this.entries) {
      const sel = e.selector.toLowerCase();
      if (!selectors.has(sel)) selectors.set(sel, []);
      selectors.get(sel)!.push({
        signature: e.signature,
        selector: e.selector,
        trust: e.trust,
        sources: e.sources,
        sourceCount: e.sources.length,
      });
      for (const s of e.sources) {
        sourcesSet.add(s);
        sourceCounts[s] = (sourceCounts[s] || 0) + 1;
      }
    }

    const poisonedSelectors: AuditReport['poisonedSelectors'] = [];
    const topCollisions: AuditReport['topCollisions'] = [];

    for (const [selector, candidates] of selectors) {
      if (candidates.length > 1) {
        const lowTrust = candidates.filter((c) => c.trust === 'low');
        const canonical = candidates.filter(
          (c) => c.trust === 'high' || c.trust === 'medium'
        );
        if (lowTrust.length > 0 && canonical.length > 0) {
          poisonedSelectors.push({
            selector,
            canonicalCount: canonical.length,
            lowTrustCount: lowTrust.length,
            signatures: candidates.map((c) => c.signature),
          });
        }
        topCollisions.push({
          selector,
          candidateCount: candidates.length,
        });
      }
    }

    poisonedSelectors.sort((a, b) => b.lowTrustCount - a.lowTrustCount);
    topCollisions.sort((a, b) => b.candidateCount - a.candidateCount);

    return {
      totalSignatures: this.entries.length,
      totalSelectors: selectors.size,
      collisionSets: topCollisions.length,
      totalSources: Array.from(sourcesSet).sort(),
      signaturesPerSource: sourceCounts,
      poisonedSelectors,
      topCollisions,
    };
  }

  /**
   * Convert a dict-format registry ({ selectors: {...}, metadata: {...} }) into RegistryEntry[].
   * Trust mapping: "canonical" → "high", "community" → "medium", anything else → "low".
   */
  private parseRegistryDict(parsed: { selectors: Record<string, { signatures: Array<{ sig: string; sources: string[]; trust: string }> }> }): RegistryEntry[] {
    const entries: RegistryEntry[] = [];
    for (const [selector, entry] of Object.entries(parsed.selectors)) {
      const sigs = entry.signatures || [];
      for (const sig of sigs) {
        let trust: RegistryEntry['trust'];
        switch (sig.trust) {
          case 'canonical':
            trust = 'high';
            break;
          case 'community':
            trust = 'medium';
            break;
          default:
            trust = 'low';
        }
        entries.push({
          selector,
          signature: sig.sig,
          trust,
          sources: sig.sources,
        });
      }
    }
    return entries;
  }

  /**
   * Merge entries with the same selector+signature by combining their sources
   * (deduplicating individual source strings). Returns a new array.
   */
  private deduplicateEntries(entries: RegistryEntry[]): RegistryEntry[] {
    const map = new Map<string, RegistryEntry>();
    for (const entry of entries) {
      const key = `${entry.selector}:${entry.signature}`;
      const existing = map.get(key);
      if (existing) {
        // Merge sources, preserving trust from the first occurrence
        const merged = new Set([...existing.sources, ...entry.sources]);
        existing.sources = Array.from(merged);
      } else {
        map.set(key, { ...entry, sources: [...entry.sources] });
      }
    }
    return Array.from(map.values());
  }

  private getBuiltInRegistry(): RegistryEntry[] {
    return [
      { selector: '0xa9059cbb', signature: 'transfer(address,uint256)', trust: 'high', sources: ['ethereum-lists/4bytes', 'erc-standards'] },
      { selector: '0xa9059cbb', signature: 'transfer(address,uint256)', trust: 'high', sources: ['ethereum-lists/4bytes'] },
      { selector: '0x23b872dd', signature: 'transferFrom(address,address,uint256)', trust: 'high', sources: ['ethereum-lists/4bytes', 'erc-standards'] },
      { selector: '0x23b872dd', signature: 'transferFrom(address,address,uint256)', trust: 'high', sources: ['ethereum-lists/4bytes', 'erc-standards'] },
      { selector: '0x095ea7b3', signature: 'approve(address,uint256)', trust: 'high', sources: ['ethereum-lists/4bytes', 'erc-standards'] },
      { selector: '0x095ea7b3', signature: 'approve(address,uint256)', trust: 'high', sources: ['ethereum-lists/4bytes', 'erc-standards'] },
      { selector: '0x18160ddd', signature: 'totalSupply()', trust: 'high', sources: ['ethereum-lists/4bytes', 'erc-standards'] },
      { selector: '0x70a08231', signature: 'balanceOf(address)', trust: 'high', sources: ['ethereum-lists/4bytes', 'erc-standards'] },
      { selector: '0x41973cd9', signature: 'putCurveEpoch(address,bytes32,bytes32,bytes32,bytes32,bytes32,uint256)', trust: 'high', sources: ['ethereum-lists/4bytes'] },
      { selector: '0x23b872dd', signature: 'someMaliciousFunction(uint256,address,bytes)', trust: 'low', sources: ['openchain.xyz'] },
      { selector: '0x095ea7b3', signature: 'poisonedApprove(bytes32,uint256)', trust: 'low', sources: ['4byte.directory'] },
      { selector: '0x42842e0e', signature: 'safeTransferFrom(address,address,uint256)', trust: 'high', sources: ['ethereum-lists/4bytes', 'erc-standards'] },
      { selector: '0xdd62ed3e', signature: 'allowance(address,address)', trust: 'high', sources: ['ethereum-lists/4bytes'] },
      { selector: '0x313ce567', signature: 'symbol()', trust: 'high', sources: ['ethereum-lists/4bytes'] },
      { selector: '0x06fdde03', signature: 'name()', trust: 'high', sources: ['ethereum-lists/4bytes'] },
      { selector: '0xa9059cbb', signature: 'fakeTransfer(address,uint256,bool)', trust: 'low', sources: ['openchain.xyz'] },
      { selector: '0x18160ddd', signature: 'getTotal()', trust: 'low', sources: ['4byte.directory'] },
    ];
  }
}
