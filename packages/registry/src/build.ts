#!/usr/bin/env node

/**
 * Main registry build pipeline.
 *
 * Pipeline steps:
 *   1. Fetch: clone ethereum-lists/4bytes and otterscan/topic0 (--depth=1, $TMPDIR)
 *   2. Normalize: parse entries, compute selectors/hashes, canonicalize signatures
 *   3. Collate: group by selector, deduplicate, merge provenance, assign trust
 *   4. Build: construct RegistryDataset
 *   5. Checksum: SHA-256 of the canonical JSON
 *   6. Report: generate audit report (JSON + Markdown)
 *   7. Output: write registry/v1/ dataset + report files
 *
 * Designed to be run as: npx tsx src/build.ts  or  node dist/build.js
 */

import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

import { fetchFourBytes, getFourBytesCommit, type FourBytesRawEntry } from './sources/fourbytes.js';
import { fetchTopic0, getTopic0Commit, type Topic0RawEntry } from './sources/topic0.js';
import { computeSelector, computeTopic0, normalizeSignature } from './normalize.js';
import { collate, buildGroupMap, type RawSigInput } from './collate.js';
import { computeChecksum } from './checksum.js';
import { generateAuditReport, auditReportToJson, auditReportToMarkdown } from './report.js';
import type { RegistryDataset, RegistryMetadata } from './types.js';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const PIPELINE_VERSION = '1.0.0';
const DATASET_VERSION = '1.0.0';

interface BuildOptions {
  /** Output directory (default: registry/v1 inside CWD). */
  outDir?: string;
  /** Temp directory for git clones (default: system tmpdir). */
  tmpDir?: string;
  /** Git ref for 4bytes (default: HEAD). */
  fourBytesRef?: string;
}

// ---------------------------------------------------------------------------
// Pipeline Steps
// ---------------------------------------------------------------------------

/**
 * Run the full registry build pipeline.
 *
 * @returns  The path of the output directory.
 */
export async function buildRegistry(options: BuildOptions = {}): Promise<string> {
  const outDir = options.outDir ?? join(process.cwd(), 'registry', 'v1');
  const tmpDir = options.tmpDir ?? join(tmpdir(), 'calldata-guard-build');

  console.log('[pipeline] Starting registry build...');
  console.log(`[pipeline] Output: ${outDir}`);
  console.log(`[pipeline] Work dir: ${tmpDir}`);

  // Ensure output directory
  if (!existsSync(outDir)) {
    mkdirSync(outDir, { recursive: true });
  }

  // -----------------------------------------------------------------------
  // Step 1: Fetch sources
  // -----------------------------------------------------------------------
  console.log('\n=== Step 1: Fetch sources ===');

  const fourBytesDir = join(tmpDir, '4bytes');
  const topic0Dir = join(tmpDir, 'topic0');

  console.log('[fetch] Cloning ethereum-lists/4bytes...');
  const rawFourBytes = fetchFourBytes(fourBytesDir, options.fourBytesRef);
  const fourBytesCommit = getFourBytesCommit(fourBytesDir);

  console.log('[fetch] Cloning otterscan/topic0...');
  const rawTopic0 = fetchTopic0(topic0Dir);
  const topic0Commit = getTopic0Commit(topic0Dir);

  console.log(`[fetch] 4bytes: ${rawFourBytes.length} entries (commit: ${fourBytesCommit ?? 'unknown'})`);
  console.log(`[fetch] topic0: ${rawTopic0.length} entries (commit: ${topic0Commit ?? 'unknown'})`);

  const sourceCommits: Record<string, string | undefined> = {
    '4bytes': fourBytesCommit,
    topic0: topic0Commit,
  };

  // -----------------------------------------------------------------------
  // Step 2: Normalize
  // -----------------------------------------------------------------------
  console.log('\n=== Step 2: Normalize ===');

  // Build function entry groups (keyed by 4-byte selector)
  const functionSigs: Array<{ selector: string; signature: string; source: string; commit?: string }> = [];
  let skippedInvalid = 0;

  for (const entry of rawFourBytes) {
    try {
      const sig = normalizeSignature(entry.signature);
      const selector = computeSelector(sig);
      // Verify the computed selector matches the claimed one
      const claimed = entry.hex.toLowerCase();
      const computed = selector.slice(2).toLowerCase();
      if (claimed !== computed) {
        skippedInvalid++;
        continue;
      }
      functionSigs.push({ selector: computed, signature: sig, source: '4bytes', commit: fourBytesCommit });
    } catch {
      skippedInvalid++;
    }
  }

  // Build event entry groups (keyed by topic0)
  const eventSigs: Array<{ selector: string; signature: string; source: string; commit?: string }> = [];

  for (const entry of rawTopic0) {
    try {
      const sig = normalizeSignature(entry.signature);
      const topic0 = computeTopic0(sig);
      const claimed = entry.hash.toLowerCase();
      const computed = topic0.slice(2).toLowerCase();
      if (claimed !== computed) {
        skippedInvalid++;
        continue;
      }
      eventSigs.push({ selector: computed, signature: sig, source: 'topic0', commit: topic0Commit });
    } catch {
      skippedInvalid++;
    }
  }

  console.log(`[normalize] ${functionSigs.length} valid function sigs, ${eventSigs.length} valid event sigs, ${skippedInvalid} skipped`);

  // -----------------------------------------------------------------------
  // Step 3: Collate
  // -----------------------------------------------------------------------
  console.log('\n=== Step 3: Collate ===');

  const functionGroupMap = buildGroupMap(functionSigs);
  const eventGroupMap = buildGroupMap(eventSigs);

  const totalSources = 2; // 4bytes + topic0

  const entries = collate(functionGroupMap, eventGroupMap, totalSources, sourceCommits);

  console.log(`[collate] ${Object.keys(entries).length} distinct selectors after collation`);

  // -----------------------------------------------------------------------
  // Step 4: Build dataset
  // -----------------------------------------------------------------------
  console.log('\n=== Step 4: Build dataset ===');

  const rawTotal = rawFourBytes.length + rawTopic0.length;
  const uniqueSigCount = new Set(
    Object.values(entries).flatMap(e => e.signatures.map(s => s.canonicalSignature)),
  ).size;
  const collisionCount = Object.values(entries).filter(e => e.isCollision).length;

  const metadata: RegistryMetadata = {
    totalSelectors: Object.keys(entries).length,
    totalRawSignatures: rawTotal,
    totalUniqueSignatures: uniqueSigCount,
    collisionSelectors: collisionCount,
    sourceCounts: {
      '4bytes': rawFourBytes.length,
      topic0: rawTopic0.length,
    },
    pipelineVersion: PIPELINE_VERSION,
    sourceCommits,
  };

  const dataset: RegistryDataset = {
    version: DATASET_VERSION,
    builtAt: new Date().toISOString(),
    checksum: '',
    entries,
    metadata,
  };

  // -----------------------------------------------------------------------
  // Step 5: Checksum
  // -----------------------------------------------------------------------
  console.log('\n=== Step 5: Checksum ===');

  const checksum = computeChecksum({ ...dataset, checksum: undefined });
  dataset.checksum = checksum;

  console.log(`[checksum] SHA-256: ${checksum}`);

  // -----------------------------------------------------------------------
  // Step 6: Audit report
  // -----------------------------------------------------------------------
  console.log('\n=== Step 6: Generate audit report ===');

  const report = generateAuditReport(dataset as RegistryDataset);

  console.log(`[report] ${report.totalSelectors} selectors, ${report.totalCollisionSets} collision sets`);
  console.log(`[report] Trust distribution:`, report.trustDistribution);

  // -----------------------------------------------------------------------
  // Step 7: Output
  // -----------------------------------------------------------------------
  console.log('\n=== Step 7: Write output files ===');

  const datasetPath = join(outDir, 'registry.json');
  const reportPath = join(outDir, 'audit-report.json');
  const markdownPath = join(outDir, 'audit-report.md');
  const checksumPath = join(outDir, 'checksum.txt');

  writeFileSync(datasetPath, JSON.stringify(dataset, null, 2), 'utf-8');
  writeFileSync(reportPath, auditReportToJson(report), 'utf-8');
  writeFileSync(markdownPath, auditReportToMarkdown(report), 'utf-8');
  writeFileSync(checksumPath, checksum, 'utf-8');

  console.log(`[output] Dataset:     ${datasetPath}`);
  console.log(`[output] Report JSON: ${reportPath}`);
  console.log(`[output] Report MD:   ${markdownPath}`);
  console.log(`[output] Checksum:    ${checksumPath}`);

  console.log('\n=== Build complete ===');
  return outDir;
}

// ---------------------------------------------------------------------------
// CLI entry point
// ---------------------------------------------------------------------------

// When run directly (not imported)
buildRegistry().catch(err => {
  console.error('[pipeline] Build failed:', err);
  process.exit(1);
});
