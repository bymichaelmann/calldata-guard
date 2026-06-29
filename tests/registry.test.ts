import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { keccak256, toUtf8Bytes } from 'ethers';

// ---------------------------------------------------------------------------
// Helper: load the registry fixture (dict format with selectors/metadata)
// ---------------------------------------------------------------------------
interface SignatureEntry {
  sig: string;
  sources: string[];
  trust: string;
}

interface SelectorEntry {
  signatures: SignatureEntry[];
  collides: boolean;
}

interface RegistryFixture {
  selectors: Record<string, SelectorEntry>;
  metadata: {
    builtAt: string;
    sources: string[];
    totalSelectors: number;
    totalCollisions: number;
    totalSignatures: number;
  };
}

function loadRegistryFixture(): RegistryFixture {
  const path = resolve(__dirname, '..', 'registry', 'v1', 'registry.json');
  const raw = readFileSync(path, 'utf-8');
  return JSON.parse(raw) as RegistryFixture;
}

// ---------------------------------------------------------------------------
// Helpers mirroring the expected registry utility functions
// ---------------------------------------------------------------------------

/**
 * Normalize a function signature: strip whitespace, ensure consistent
 * spacing after commas, and lowercase the function name.
 */
function normalizeSignature(sig: string): string {
  return sig
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ',')
    .replace(/\s*\(\s*/g, '(')
    .replace(/\s*\)\s*/g, ')')
    .trim();
}

/**
 * Compute the 4-byte selector for a function signature.
 * selector = keccak256(signature).slice(0, 4)
 */
function computeSelector(sig: string): string {
  const normalized = normalizeSignature(sig);
  const hash = keccak256(toUtf8Bytes(normalized));
  return hash.slice(0, 10); // keccak256 returns 0x-prefixed hex
}

/**
 * Collate all signatures from the registry, grouped by selector.
 * For each selector, collect all signatures and flag collisions.
 */
interface CollatedGroup {
  selector: string;
  signatures: string[];
  sources: string[][];
  trust: string[];
  collides: boolean;
}

function collateGroups(registry: RegistryFixture): CollatedGroup[] {
  const groups: CollatedGroup[] = [];
  for (const [selector, entry] of Object.entries(registry.selectors)) {
    groups.push({
      selector,
      signatures: entry.signatures.map((s) => s.sig),
      sources: entry.signatures.map((s) => s.sources),
      trust: entry.signatures.map((s) => s.trust),
      collides: entry.collides,
    });
  }
  return groups;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('registry utilities', () => {
  // --- normalize signature ---
  describe('normalizeSignature', () => {
    it('should normalize a standard signature', () => {
      expect(normalizeSignature('transfer(address,uint256)')).toBe(
        'transfer(address,uint256)'
      );
    });

    it('should strip extra whitespace', () => {
      expect(normalizeSignature('  transfer( address , uint256 ) ')).toBe(
        'transfer(address,uint256)'
      );
    });

    it('should preserve case of function name (EVM selectors are case-sensitive)', () => {
      expect(normalizeSignature('Transfer(address,uint256)')).toBe(
        'Transfer(address,uint256)'
      );
    });
  });

  // --- compute selector ---
  describe('computeSelector', () => {
    it('should compute 0xa9059cbb for transfer(address,uint256)', () => {
      expect(computeSelector('transfer(address,uint256)')).toBe('0xa9059cbb');
    });

    it('should compute 0x23b872dd for transferFrom(address,address,uint256)', () => {
      expect(computeSelector('transferFrom(address,address,uint256)')).toBe(
        '0x23b872dd'
      );
    });

    it('should produce the same selector regardless of whitespace', () => {
      const a = computeSelector('approve(address,uint256)');
      const b = computeSelector('  approve( address , uint256 ) ');
      expect(a).toBe(b);
    });
  });

  // --- collate groups by selector ---
  describe('collateGroups', () => {
    it('should produce one group per selector in the registry', () => {
      const registry = loadRegistryFixture();
      const groups = collateGroups(registry);
      expect(groups).toHaveLength(registry.metadata.totalSelectors);
    });

    it('should flag 0x23b872dd as a collision', () => {
      const registry = loadRegistryFixture();
      const groups = collateGroups(registry);
      const collision = groups.find((g) => g.selector === '0x23b872dd');
      expect(collision).toBeDefined();
      expect(collision!.collides).toBe(true);
      expect(collision!.signatures).toHaveLength(2);
    });

    it('should collect all signatures for each selector', () => {
      const registry = loadRegistryFixture();
      const groups = collateGroups(registry);
      const totalSigs = groups.reduce((sum, g) => sum + g.signatures.length, 0);
      expect(totalSigs).toBe(registry.metadata.totalSignatures);
    });
  });
});
