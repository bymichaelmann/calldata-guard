import chalk from 'chalk';
import { Registry } from './registry.js';
import {
  printHeader,
  printLabelValue,
  LABEL,
  VALUE,
  DIM,
  SUCCESS,
  HIGHLIGHT,
} from './display.js';

export interface AuditOpts {
  json?: boolean;
}

export interface AuditResult {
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

export async function auditAction(opts: AuditOpts): Promise<void> {
  const registry = new Registry();
  await registry.load();
  const report = registry.generateAuditReport();

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  printHeader('Registry Provenance Report');
  console.log(`  ${DIM('Generated from reproducible multi-source signature registry')}\n`);

  printLabelValue('Total Signatures', report.totalSignatures.toLocaleString());
  printLabelValue('Total Selectors', report.totalSelectors.toLocaleString());
  printLabelValue('Collision Sets', report.collisionSets.toLocaleString());
  printLabelValue('Data Sources', report.totalSources.join(', '));

  console.log(`\n  ${LABEL('Signatures Per Source')}:`);
  for (const [source, count] of Object.entries(report.signaturesPerSource)) {
    console.log(`    ${DIM('•')} ${HIGHLIGHT(source)}: ${VALUE(count.toLocaleString())}`);
  }

  if (report.poisonedSelectors.length > 0) {
    console.log(`\n  ${chalk.red.bold('⚠ Most Poisoned Selectors')}:`);
    for (const ps of report.poisonedSelectors.slice(0, 10)) {
      console.log(
        `    ${chalk.red('•')} ${HIGHLIGHT(ps.selector)} — ${ps.lowTrustCount} low-trust shadowing ${ps.canonicalCount} canonical`
      );
      for (const sig of ps.signatures) {
        console.log(`       ${DIM(sig)}`);
      }
    }
  }

  if (report.topCollisions.length > 0) {
    console.log(`\n  ${LABEL('Largest Collision Sets')}:`);
    for (const tc of report.topCollisions.slice(0, 10)) {
      console.log(`    ${DIM('•')} ${HIGHLIGHT(tc.selector)} — ${VALUE(`${tc.candidateCount} candidates`)}`);
    }
  }

  console.log(`\n  ${SUCCESS('✓ Report generated from reproducible registry.')}`);
}
