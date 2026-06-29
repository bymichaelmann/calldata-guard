import chalk from 'chalk';
import { type Candidate, Registry } from './registry.js';
import {
  printHeader,
  printLabelValue,
  LABEL,
  VALUE,
  DIM,
  SUCCESS,
  WARN,
  HIGHLIGHT,
} from './display.js';

export interface LookupOpts {
  json?: boolean;
}

export interface LookupResult {
  selector: string;
  candidates: Candidate[];
  collision: boolean;
  collisionWarning: string | null;
  poisoningWarning: string | null;
}

export async function lookupAction(selector: string, opts: LookupOpts): Promise<void> {
  const registry = new Registry();
  await registry.load();

  const normalized = selector.toLowerCase().startsWith('0x')
    ? selector.toLowerCase()
    : '0x' + selector.toLowerCase();

  const candidates = registry.resolveSelector(normalized);
  const collision = registry.detectCollision(normalized);

  let collisionWarning: string | null = null;
  let poisoningWarning: string | null = null;

  if (collision) {
    if (collision.candidates.length > 1) {
      collisionWarning = `SIGNATURE_AMBIGUOUS: Selector ${normalized} has ${collision.candidates.length} candidate signatures.`;
    }
    const poisoned = collision.candidates.filter((c) => c.trust === 'low');
    const canonical = collision.candidates.filter(
      (c) => c.trust === 'high' || c.trust === 'medium'
    );
    if (poisoned.length > 0 && canonical.length > 0) {
      poisoningWarning = `POSSIBLE_POISONING: Selector ${normalized} has ${poisoned.length} low-trust signature(s) shadowing canonical signatures.`;
    }
  }

  const result: LookupResult = {
    selector: normalized,
    candidates,
    collision: collision !== null,
    collisionWarning,
    poisoningWarning,
  };

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  printHeader('Selector Lookup');
  printLabelValue('Selector', normalized);
  printLabelValue('Candidates', candidates.length.toString());

  if (candidates.length === 0) {
    console.log(`\n  ${WARN('No signatures found for this selector.')}`);
    return;
  }

  console.log(`\n  ${LABEL('Signatures')}:`);
  for (const c of candidates) {
    const trustIcon =
      c.trust === 'high'
        ? SUCCESS('✓')
        : c.trust === 'medium'
          ? WARN('~')
          : chalk.red('⚠');
    const sources = c.sources?.length ? ` [${c.sources.join(', ')}]` : '';
    console.log(`    ${trustIcon} ${HIGHLIGHT(c.signature)}${sources}`);
    if (c.sourceCount && c.sourceCount > 1) {
      console.log(`       ${DIM(`${c.sourceCount} independent sources`)}`);
    }
  }

  if (result.collision || result.poisoningWarning) {
    console.log(`\n  ${chalk.red.bold('⚠ Flags')}:`);
    if (result.collision) {
      console.log(`    ${chalk.yellow('•')} ${result.collisionWarning}`);
    }
    if (result.poisoningWarning) {
      console.log(`    ${chalk.red('•')} ${result.poisoningWarning}`);
    }
  } else {
    console.log(`\n  ${SUCCESS('✓ No collision detected — single unambiguous signature.')}`);
  }
}
