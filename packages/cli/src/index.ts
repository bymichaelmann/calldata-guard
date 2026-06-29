#!/usr/bin/env node
import { Command } from 'commander';
import chalk from 'chalk';
import { decodeAction } from './decode.js';
import { lookupAction } from './lookup.js';
import { auditAction } from './audit.js';

const program = new Command();

program
  .name('calldata-guard')
  .description('Provenance-aware EVM calldata decoding with collision and signature poisoning detection')
  .version('1.0.0');

program
  .command('decode')
  .description('Decode calldata hex or a transaction hash')
  .argument('<input>', 'Calldata hex string (0x-prefixed) or transaction hash')
  .option('-r, --rpc <url>', 'Ethereum RPC endpoint URL (required for txhash decoding)')
  .option('--json', 'Output as JSON instead of formatted text')
  .action(async (input: string, opts: { rpc?: string; json?: boolean }) => {
    try {
      await decodeAction(input, {
        rpcUrl: opts.rpc,
        json: opts.json ?? false,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`\n${chalk.red.bold('✗ Error:')} ${msg}`);
      process.exit(1);
    }
  });

program
  .command('lookup')
  .description('Look up a 4-byte selector and return all candidate signatures')
  .argument('<selector>', '4-byte selector (0x-prefixed hex, e.g. 0xa9059cbb)')
  .option('--json', 'Output as JSON instead of formatted text')
  .action(async (selector: string, opts: { json?: boolean }) => {
    try {
      await lookupAction(selector, {
        json: opts.json ?? false,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`\n${chalk.red.bold('✗ Error:')} ${msg}`);
      process.exit(1);
    }
  });

program
  .command('audit')
  .description('Print a provenance report for the signature registry')
  .option('--json', 'Output as JSON instead of formatted text')
  .action(async (opts: { json?: boolean }) => {
    try {
      await auditAction({ json: opts.json ?? false });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`\n${chalk.red.bold('✗ Error:')} ${msg}`);
      process.exit(1);
    }
  });

program.parse(process.argv);
