/**
 * Audit report generation for the registry.
 *
 * Produces counts per source, collision sets, top poisoned selectors,
 * and trust distribution from a built RegistryDataset.
 */

import type { RegistryDataset, AuditReport, CollisionReport, TrustLevel } from './types.js';

/**
 * Generate a full audit report from a completed registry dataset.
 *
 * @param dataset  The built registry dataset.
 * @returns        An AuditReport with all computed fields.
 */
export function generateAuditReport(dataset: RegistryDataset): AuditReport {
  const entries = Object.values(dataset.entries);
  const allSignatures = entries.flatMap(e => e.signatures);
  const now = new Date().toISOString();

  // Per-source counts (count unique signature occurrences per source)
  const sourceCounts: Record<string, number> = {};
  for (const sig of allSignatures) {
    for (const prov of sig.provenance) {
      sourceCounts[prov.source] = (sourceCounts[prov.source] ?? 0) + 1;
    }
  }

  // Collision sets
  const collisionSets: CollisionReport[] = [];
  for (const entry of entries) {
    if (!entry.isCollision) continue;
    const trustLevels: Record<string, TrustLevel> = {};
    for (const sig of entry.signatures) {
      trustLevels[sig.canonicalSignature] = sig.trust;
    }
    const hasCanonical = entry.signatures.some(s => s.trust === 'canonical');
    const hasLower = entry.signatures.some(s => s.trust !== 'canonical');
    const possiblyPoisoned = hasCanonical && hasLower;

    collisionSets.push({
      selector: '0x' + entry.selector,
      type: entry.type,
      candidateCount: entry.signatures.length,
      signatures: entry.signatures.map(s => s.canonicalSignature),
      trustLevels,
      possiblyPoisoned,
    });
  }

  // Sort by candidate count descending (most collisions first)
  collisionSets.sort((a, b) => b.candidateCount - a.candidateCount);

  // Top poisoned selectors (prioritise possiblyPoisoned, then candidate count)
  const topPoisonedSelectors = [...collisionSets].sort((a, b) => {
    if (a.possiblyPoisoned !== b.possiblyPoisoned) {
      return a.possiblyPoisoned ? -1 : 1;
    }
    return b.candidateCount - a.candidateCount;
  });

  // Trust distribution
  const trustDistribution: Record<TrustLevel, number> = {
    canonical: 0,
    verified: 0,
    community: 0,
    unverified: 0,
  };
  for (const sig of allSignatures) {
    trustDistribution[sig.trust]++;
  }

  // Raw entry counts (estimation from source counts)
  const totalRawEntries = Object.values(sourceCounts).reduce((a, b) => a + b, 0);

  // Unique signatures count
  const uniqueSigs = new Set(allSignatures.map(s => s.canonicalSignature));

  return {
    generatedAt: now,
    sourceCounts,
    totalSelectors: entries.length,
    totalRawEntries,
    totalUniqueEntries: entries.length,
    totalUniqueSignatures: uniqueSigs.size,
    totalCollisionSets: collisionSets.length,
    collisionSets,
    topPoisonedSelectors: topPoisonedSelectors.slice(0, 20),
    trustDistribution,
    datasetChecksum: dataset.checksum,
  };
}

/**
 * Render the audit report as a human-readable markdown string.
 */
export function auditReportToMarkdown(report: AuditReport): string {
  const lines: string[] = [];

  lines.push('# Registry Audit Report');
  lines.push('');
  lines.push(`Generated at: ${report.generatedAt}`);
  lines.push(`Dataset checksum: ${report.datasetChecksum}`);
  lines.push('');
  lines.push('## Overview');
  lines.push('');
  lines.push(`- Total distinct selectors: ${report.totalSelectors}`);
  lines.push(`- Total raw entries (from all sources): ${report.totalRawEntries}`);
  lines.push(`- Total unique entries: ${report.totalUniqueEntries}`);
  lines.push(`- Total unique signatures: ${report.totalUniqueSignatures}`);
  lines.push(`- Collision sets: ${report.totalCollisionSets}`);
  lines.push('');

  lines.push('## Per-Source Counts');
  lines.push('');
  lines.push('| Source | Entries |');
  lines.push('|--------|---------|');
  for (const [source, count] of Object.entries(report.sourceCounts).sort((a, b) => b[1] - a[1])) {
    lines.push(`| ${source} | ${count} |`);
  }
  lines.push('');

  lines.push('## Trust Distribution');
  lines.push('');
  lines.push('| Level | Count |');
  lines.push('|-------|-------|');
  for (const [level, count] of Object.entries(report.trustDistribution).sort()) {
    lines.push(`| ${level} | ${count} |`);
  }
  lines.push('');

  if (report.collisionSets.length > 0) {
    lines.push('## Collision Sets');
    lines.push('');
    lines.push(`Total: ${report.totalCollisionSets} selectors with multiple distinct signatures.`);
    lines.push('');

    for (const cs of report.collisionSets.slice(0, 50)) {
      lines.push(`### ${cs.selector} (${cs.type})`);
      lines.push(`- Candidates: ${cs.candidateCount}`);
      lines.push(`- Possibly poisoned: ${cs.possiblyPoisoned ? '⚠ YES' : 'No'}`);
      lines.push('- Signatures:');
      for (const sig of cs.signatures) {
        const trust = cs.trustLevels[sig] ?? 'unknown';
        lines.push(`  - \`${sig}\` (trust: ${trust})`);
      }
      lines.push('');
    }

    if (report.collisionSets.length > 50) {
      lines.push(`*... and ${report.collisionSets.length - 50} more collision sets.*`);
      lines.push('');
    }
  }

  lines.push('## Top Possibly-Poisoned Selectors');
  lines.push('');
  if (report.topPoisonedSelectors.length === 0) {
    lines.push('None detected.');
  } else {
    lines.push('| Selector | Type | Candidates | Poisoned |');
    lines.push('|----------|------|------------|----------|');
    for (const cs of report.topPoisonedSelectors) {
      lines.push(`| \`${cs.selector}\` | ${cs.type} | ${cs.candidateCount} | ${cs.possiblyPoisoned ? '⚠' : ''} |`);
    }
  }
  lines.push('');

  return lines.join('\n');
}

/**
 * Render the audit report as a compact JSON object (no circular refs).
 */
export function auditReportToJson(report: AuditReport): string {
  return JSON.stringify(report, null, 2);
}
