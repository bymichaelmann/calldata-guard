import chalk from 'chalk';
import { ethers } from 'ethers';
import { type Candidate, Registry } from './registry.js';
import {
  printHeader,
  printLabelValue,
  LABEL,
  VALUE,
  DIM,
  WARN,
  SUCCESS,
  HIGHLIGHT,
  truncateHex,
  formatAddress,
} from './display.js';

export interface DecodeOpts {
  rpcUrl?: string;
  json?: boolean;
}

export interface DecodeResult {
  selector: string;
  rawData: string;
  candidates: Candidate[];
  warnings: string[];
  bestGuess: Candidate | null;
  txInfo?: {
    hash: string;
    from: string;
    to: string;
    value: string;
    blockNumber?: number;
  };
}

export async function decodeAction(input: string, opts: DecodeOpts): Promise<void> {
  const isTxHash = input.startsWith('0x') && input.length === 66;
  const registry = new Registry();
  await registry.load();

  let rawData: string;
  let txInfo: DecodeResult['txInfo'] = undefined;

  if (isTxHash) {
    if (!opts.rpcUrl) {
      throw new Error('--rpc is required when decoding a transaction hash');
    }
    const provider = new ethers.JsonRpcProvider(opts.rpcUrl);
    const tx = await provider.getTransaction(input);
    if (!tx) {
      throw new Error(`Transaction not found: ${input}`);
    }
    rawData = tx.data;
    txInfo = {
      hash: tx.hash,
      from: tx.from,
      to: tx.to ?? '(contract creation)',
      value: ethers.formatEther(tx.value),
      blockNumber: tx.blockNumber ?? undefined,
    };
  } else {
    rawData = input;
  }

  if (!rawData.startsWith('0x')) {
    rawData = '0x' + rawData;
  }
  if (rawData === '0x' || rawData.length < 10) {
    const result: DecodeResult = {
      selector: '0x',
      rawData,
      candidates: [],
      warnings: [],
      bestGuess: null,
      txInfo,
    };
    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      printHeader('Decode Result: Value Transfer');
      console.log(`  ${WARN('No calldata — this is a value-only transfer.')}`);
    }
    return;
  }

  const selector = rawData.slice(0, 10).toLowerCase();
  const candidates = registry.resolveSelector(selector);
  const collision = registry.detectCollision(selector);
  const warnings: string[] = [];

  if (collision) {
    const poisoned = collision.candidates.filter((c) => c.trust === 'low');
    const canonical = collision.candidates.filter((c) => c.trust === 'high' || c.trust === 'medium');
    if (poisoned.length > 0 && canonical.length > 0) {
      warnings.push(
        `POSSIBLE_POISONING: Selector ${selector} has ${poisoned.length} low-trust signature(s) shadowing canonical signatures.`
      );
    }
    if (collision.candidates.length > 1) {
      warnings.push(
        `SIGNATURE_AMBIGUOUS: Selector ${selector} has ${collision.candidates.length} candidate signatures.`
      );
    }
  }

  const ranked = [...candidates].sort((a, b) => {
    const trustOrder = { high: 3, medium: 2, low: 1 };
    const aTrust = trustOrder[a.trust as keyof typeof trustOrder] || 0;
    const bTrust = trustOrder[b.trust as keyof typeof trustOrder] || 0;
    if (bTrust !== aTrust) return bTrust - aTrust;
    return (b.sourceCount || 1) - (a.sourceCount || 1);
  });

  const bestGuess = ranked.length > 0 ? ranked[0] : null;

  const result: DecodeResult = {
    selector,
    rawData,
    candidates: ranked,
    warnings,
    bestGuess,
    txInfo,
  };

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  printHeader('Decode Result');
  if (txInfo) {
    printLabelValue('Transaction', txInfo.hash);
    printLabelValue('From', formatAddress(txInfo.from));
    printLabelValue('To', formatAddress(txInfo.to));
    printLabelValue('Value', txInfo.value + ' ETH');
    if (txInfo.blockNumber) {
      printLabelValue('Block', txInfo.blockNumber.toString());
    }
  }
  printLabelValue('Selector', selector);
  printLabelValue('Raw Data', truncateHex(rawData, 80));

  if (candidates.length === 0) {
    console.log(`  ${WARN('No matching signatures found in registry.')}`);
    console.log(`  ${DIM('The selector may be from a custom or uncommon contract.')}`);
    return;
  }

  console.log(`\n  ${LABEL('Candidates')} (${candidates.length}):`);
  for (const c of ranked) {
    const trustIcon = c.trust === 'high' ? SUCCESS('✓') : c.trust === 'medium' ? WARN('~') : chalk.red('⚠');
    const sources = c.sources?.length ? ` [${c.sources.join(', ')}]` : '';
    console.log(`    ${trustIcon} ${HIGHLIGHT(c.signature)}${sources}`);
    if (c.sources && c.sources.length > 0 && c.sourceCount && c.sourceCount > 1) {
      console.log(`       ${DIM(`${c.sourceCount} independent sources`)}`);
    }
  }

  if (bestGuess) {
    console.log(`\n  ${SUCCESS('Best Guess')}: ${HIGHLIGHT(bestGuess.signature)}`);
    if (bestGuess.sources?.length) {
      console.log(`  ${DIM(`Sources: ${bestGuess.sources.join(', ')}`)}`);
    }
  }

  if (warnings.length > 0) {
    console.log(`\n  ${chalk.red.bold('⚠ Warnings')}:`);
    for (const w of warnings) {
      console.log(`    ${chalk.red('•')} ${w}`);
    }
  }
}
