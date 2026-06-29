/**
 * Core types for the calldata-guard signature registry.
 *
 * The registry collates function and event signatures from multiple public
 * sources, detects 4-byte / topic0 collisions, and assigns provenance-based
 * trust scores so consumers can make informed decoding decisions.
 */

// ---------------------------------------------------------------------------
// Trust levels
// ---------------------------------------------------------------------------

/**
 * Provenance-based trust score for a signature.
 *
 * - **canonical**:  Officially standardized in an EIP/ERC or a well-known
 *   protocol (ERC-20, ERC-721, Uniswap, etc.). Decoding with this signature
 *   is almost certainly correct.
 * - **verified**:   Independently confirmed by 2+ independent sources and no
 *   collision shadowing a canonical entry.
 * - **community**:  Present in one or more open-source databases but not yet
 *   independently confirmed. Likely correct but not guaranteed.
 * - **unverified**: Only seen from a single source or with conflicting reports.
 *   Should be shown last in any candidate list.
 */
export type TrustLevel = 'canonical' | 'verified' | 'community' | 'unverified';

// ---------------------------------------------------------------------------
// Core data structures
// ---------------------------------------------------------------------------

/**
 * Provenance record: which source(s) supplied this signature and optionally
 * which commit / timestamp they were fetched at.
 */
export interface Provenance {
  /** Source identifier, e.g. "4bytes", "topic0". */
  source: string;
  /** Git commit or version of the source snapshot (when available). */
  commit?: string;
  /** ISO-8601 timestamp of the fetch. */
  fetchedAt?: string;
}

/**
 * A single signature entry in the registry keyed by selector.
 */
export interface RegistryEntrySignature {
  /** Human-readable function or event signature. */
  signature: string;
  /** Normalised canonical form of the signature. */
  canonicalSignature: string;
  /** Provenance records — every source that supplied this signature. */
  provenance: Provenance[];
  /** Computed trust level. */
  trust: TrustLevel;
  /** When true, this signature collides with at least one other distinct signature on the same selector. */
  inCollisionSet: boolean;
  /** Human-readable label for known standards (e.g. "ERC20", "ERC721"). */
  standardTag?: string;
}

/**
 * A single entry in the registry, keyed by its 4-byte selector (function) or
 * 32-byte topic0 hash (event).
 */
export interface RegistryEntry {
  /** Hex selector: "0x" + 4 hex bytes (8 hex chars) for functions, or 32 bytes (64 hex chars) for events. */
  selector: string;
  /** All candidate signatures that hash to this selector. */
  signatures: RegistryEntrySignature[];
  /** True when there are 2+ distinct canonical forms among the candidates. */
  isCollision: boolean;
  /** The highest trust level among all candidates. */
  bestTrust: TrustLevel;
  /** Suggested "best guess" signature — highest trust, or undefined on tie. */
  bestSignature?: string;
  /** Entry type. */
  type: 'function' | 'event';
}

// ---------------------------------------------------------------------------
// Dataset / snapshot types
// ---------------------------------------------------------------------------

/**
 * The complete, immutable registry dataset produced by the build pipeline.
 */
export interface RegistryDataset {
  /** Schema version, e.g. "1.0.0". */
  version: string;
  /** ISO-8601 timestamp when this dataset was built. */
  builtAt: string;
  /** Hex-encoded SHA-256 checksum of the canonical JSON form. */
  checksum: string;
  /** Registry entries keyed by selector (hex string). */
  entries: Record<string, RegistryEntry>;
  /** Metadata about the build pipeline. */
  metadata: RegistryMetadata;
}

/**
 * Metadata attached to each registry snapshot.
 */
export interface RegistryMetadata {
  /** Number of distinct selectors in the dataset. */
  totalSelectors: number;
  /** Total raw signatures before dedup. */
  totalRawSignatures: number;
  /** Signatures after dedup. */
  totalUniqueSignatures: number;
  /** Number of selectors with collisions. */
  collisionSelectors: number;
  /** Per-source signature counts. */
  sourceCounts: Record<string, number>;
  /** Build pipeline version. */
  pipelineVersion: string;
  /** Commit hashes of the fetched sources. */
  sourceCommits: Record<string, string | undefined>;
}

// ---------------------------------------------------------------------------
// Audit report types
// ---------------------------------------------------------------------------

/**
 * A single collision set — one selector with multiple distinct signatures.
 */
export interface CollisionReport {
  selector: string;
  type: 'function' | 'event';
  /** Number of distinct signatures. */
  candidateCount: number;
  /** The distinct signatures involved. */
  signatures: string[];
  /** Trust levels per signature. */
  trustLevels: Record<string, TrustLevel>;
  /** When a canonical signature exists alongside lower-trust ones, flag as possibly poisoned. */
  possiblyPoisoned: boolean;
}

/**
 * Full audit report produced alongside the registry snapshot.
 */
export interface AuditReport {
  /** ISO-8601 timestamp. */
  generatedAt: string;
  /** Per-source count of entries contributed. */
  sourceCounts: Record<string, number>;
  /** Total distinct selectors. */
  totalSelectors: number;
  /** Total raw (pre-dedup) entries fetched. */
  totalRawEntries: number;
  /** Total after dedup. */
  totalUniqueEntries: number;
  /** Total unique signatures (across all selectors). */
  totalUniqueSignatures: number;
  /** Number of selectors with collisions. */
  totalCollisionSets: number;
  /** Detailed collision sets. */
  collisionSets: CollisionReport[];
  /** Top-N most poisoned selectors. */
  topPoisonedSelectors: CollisionReport[];
  /** Breakdown by trust level. */
  trustDistribution: Record<TrustLevel, number>;
  /** Build checksum (same as RegistryDataset.checksum). */
  datasetChecksum: string;
}
