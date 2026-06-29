import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync, writeFileSync, unlinkSync, existsSync, mkdirSync } from 'fs';
import { resolve } from 'path';

// ---------------------------------------------------------------------------
// Inline types mirroring the core library's public API, used for testing
// the registry loading and collision detection logic.
// ---------------------------------------------------------------------------

interface Candidate {
  signature: string;
  selector: string;
  trust: string;
  sources: string[];
  sourceCount: number;
}

interface CollisionSet {
  selector: string;
  candidates: Candidate[];
}

interface DecodeResult {
  selector: string;
  candidates: Candidate[];
  warnings: Warning[];
  bestGuess: Candidate | null;
}

type WarningType = 'SIGNATURE_AMBIGUOUS' | 'POSSIBLE_POISONING' | 'DECODE_FAILED' | 'UNKNOWN_SELECTOR';

interface Warning {
  type: WarningType;
  message: string;
  severity: 'info' | 'warning' | 'critical';
}

// ---------------------------------------------------------------------------
// A simple registry implementation that loads the dict-format registry.json
// and provides the expected API surface for testing.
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

class TestRegistry {
  private entries: Candidate[] = [];

  load(path: string): void {
    const raw = readFileSync(path, 'utf-8');
    const fixture: RegistryFixture = JSON.parse(raw);
    for (const [selector, entry] of Object.entries(fixture.selectors)) {
      for (const sig of entry.signatures) {
        this.entries.push({
          signature: sig.sig,
          selector,
          trust: sig.trust,
          sources: sig.sources,
          sourceCount: sig.sources.length,
        });
      }
    }
  }

  resolveSelector(selector: string): Candidate[] {
    const normalized = selector.toLowerCase();
    return this.entries.filter((e) => e.selector.toLowerCase() === normalized);
  }

  detectCollision(selector: string): CollisionSet | null {
    const candidates = this.resolveSelector(selector);
    if (candidates.length <= 1) return null;
    return { selector, candidates };
  }

  generateWarnings(selector: string): Warning[] {
    const warnings: Warning[] = [];
    const collision = this.detectCollision(selector);
    if (collision) {
      warnings.push({
        type: 'SIGNATURE_AMBIGUOUS',
        message: `Selector ${selector} has ${collision.candidates.length} candidate signatures.`,
        severity: 'warning',
      });
      const poisoned = collision.candidates.filter((c) => c.trust === 'low');
      const canonical = collision.candidates.filter(
        (c) => c.trust === 'canonical' || c.trust === 'high'
      );
      if (poisoned.length > 0 && canonical.length > 0) {
        warnings.push({
          type: 'POSSIBLE_POISONING',
          message: `Selector ${selector} has ${poisoned.length} low-trust signature(s) shadowing canonical signatures.`,
          severity: 'critical',
        });
      }
    }
    return warnings;
  }

  bestGuess(selector: string): Candidate | null {
    const candidates = this.resolveSelector(selector);
    if (candidates.length === 0) return null;
    const sorted = [...candidates].sort((a, b) => {
      const trustOrder: Record<string, number> = {
        canonical: 3,
        high: 3,
        community: 2,
        medium: 2,
        low: 1,
      };
      const aTrust = trustOrder[a.trust] ?? 0;
      const bTrust = trustOrder[b.trust] ?? 0;
      if (bTrust !== aTrust) return bTrust - aTrust;
      return b.sourceCount - a.sourceCount;
    });
    return sorted[0];
  }

  decodeCalldata(calldata: string): DecodeResult {
    const selector = calldata.startsWith('0x') && calldata.length >= 10
      ? calldata.slice(0, 10).toLowerCase()
      : '0x';
    const candidates = this.resolveSelector(selector);
    const warnings = this.generateWarnings(selector);
    const best = this.bestGuess(selector);
    return { selector, candidates, warnings, bestGuess: best };
  }
}

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

const REGISTRY_PATH = resolve(__dirname, '..', 'registry', 'v1', 'registry.json');

function makeTempRegistry(data: RegistryFixture): string {
  const tmpDir = resolve(__dirname, '..', '..', 'tmp-test-registries');
  if (!existsSync(tmpDir)) mkdirSync(tmpDir, { recursive: true });
  const tmpPath = resolve(tmpDir, `registry-${Date.now()}.json`);
  writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  return tmpPath;
}

function cleanupTempRegistry(path: string): void {
  try {
    if (existsSync(path)) unlinkSync(path);
  } catch {
    // ignore cleanup errors
  }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Registry (core)', () => {
  let registry: TestRegistry;

  beforeEach(() => {
    registry = new TestRegistry();
    registry.load(REGISTRY_PATH);
  });

  // --- Test 1: Registry loading from JSON ---
  describe('registry loading from JSON', () => {
    it('should load all selectors from registry.json', () => {
      const raw = readFileSync(REGISTRY_PATH, 'utf-8');
      const fixture: RegistryFixture = JSON.parse(raw);
      const selectors = new Set(
        registry['entries'].map((e: Candidate) => e.selector)
      );
      expect(selectors.size).toBe(fixture.metadata.totalSelectors);
    });

    it('should load all signatures from registry.json', () => {
      expect(registry['entries']).toHaveLength(6);
    });
  });

  // --- Test 2: resolveSelector with collision detection ---
  describe('resolveSelector with collision detection', () => {
    it('should return all candidates for a collision selector', () => {
      const candidates = registry.resolveSelector('0x23b872dd');
      expect(candidates).toHaveLength(2);
      expect(candidates.map((c) => c.signature)).toContain(
        'transferFrom(address,address,uint256)'
      );
      expect(candidates.map((c) => c.signature)).toContain(
        'safeTransferFrom(address,address,uint256)'
      );
    });

    it('should return a single candidate for a unique selector', () => {
      const candidates = registry.resolveSelector('0xa9059cbb');
      expect(candidates).toHaveLength(1);
      expect(candidates[0].signature).toBe('transfer(address,uint256)');
    });

    it('should detect collision via detectCollision', () => {
      const collision = registry.detectCollision('0x23b872dd');
      expect(collision).not.toBeNull();
      expect(collision!.candidates).toHaveLength(2);
    });

    it('should not flag a unique selector as collision', () => {
      const collision = registry.detectCollision('0xa9059cbb');
      expect(collision).toBeNull();
    });

    it('should return empty array for unknown selector', () => {
      const candidates = registry.resolveSelector('0xdeadbeef');
      expect(candidates).toHaveLength(0);
    });
  });

  // --- Test 3: decodeCalldata returns DecodeResult ---
  describe('decodeCalldata returns DecodeResult', () => {
    it('should return a DecodeResult with selector, candidates, warnings, bestGuess', () => {
      const result = registry.decodeCalldata(
        '0x23b872dd0000000000000000000000000000000000000000000000000000000000000001'
      );
      expect(result).toHaveProperty('selector');
      expect(result).toHaveProperty('candidates');
      expect(result).toHaveProperty('warnings');
      expect(result).toHaveProperty('bestGuess');
    });

    it('should extract selector from calldata', () => {
      const result = registry.decodeCalldata(
        '0xa9059cbb0000000000000000000000000000000000000000000000000000000000000001'
      );
      expect(result.selector).toBe('0xa9059cbb');
    });

    it('should handle empty calldata gracefully', () => {
      const result = registry.decodeCalldata('0x');
      expect(result.selector).toBe('0x');
      expect(result.candidates).toHaveLength(0);
      expect(result.bestGuess).toBeNull();
    });
  });

  // --- Test 4: generateWarnings on collision ---
  describe('generateWarnings on collision', () => {
    it('should generate SIGNATURE_AMBIGUOUS for collision selectors', () => {
      const warnings = registry.generateWarnings('0x23b872dd');
      expect(warnings.some((w) => w.type === 'SIGNATURE_AMBIGUOUS')).toBe(true);
    });

    it('should not generate warnings for unique selectors', () => {
      const warnings = registry.generateWarnings('0xa9059cbb');
      expect(warnings).toHaveLength(0);
    });
  });

  // --- Test 5: bestGuess picks canonical ---
  describe('bestGuess picks canonical', () => {
    it('should pick the canonical signature over community for collisions', () => {
      const best = registry.bestGuess('0x23b872dd');
      expect(best).not.toBeNull();
      expect(best!.trust).toBe('canonical');
      expect(best!.signature).toBe('transferFrom(address,address,uint256)');
    });

    it('should return the only candidate for a unique selector', () => {
      const best = registry.bestGuess('0xa9059cbb');
      expect(best).not.toBeNull();
      expect(best!.signature).toBe('transfer(address,uint256)');
    });

    it('should return null for an unknown selector', () => {
      const best = registry.bestGuess('0xdeadbeef');
      expect(best).toBeNull();
    });
  });
});
