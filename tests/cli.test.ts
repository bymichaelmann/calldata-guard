import { describe, it, expect } from 'vitest';
import { Command } from 'commander';

// ---------------------------------------------------------------------------
// We test CLI command *parsing* by constructing a Commander program matching
// the actual CLI structure from packages/cli/src/index.ts.
// We do NOT execute actions (no I/O, no process.exit); we verify that the
// argument and option parsing works as expected.
// ---------------------------------------------------------------------------

function createTestProgram(): Command {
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
    .option('--json', 'Output as JSON instead of formatted text');

  program
    .command('lookup')
    .description('Look up a 4-byte selector and return all candidate signatures')
    .argument('<selector>', '4-byte selector (0x-prefixed hex, e.g. 0xa9059cbb)')
    .option('--json', 'Output as JSON instead of formatted text');

  program
    .command('audit')
    .description('Print a provenance report for the signature registry')
    .option('--json', 'Output as JSON instead of formatted text');

  return program;
}

// Helper: capture parsed command output
function parseArgv(args: string[]): {
  command: string;
  args: string[];
  options: Record<string, unknown>;
} {
  const program = createTestProgram();
  // Suppress help output during parse
  program.exitOverride();
  program.configureOutput({
    writeOut: () => {},
    writeErr: () => {},
  });

  const captured = program.parse(['node', 'calldata-guard', ...args]);

  // Commander stores parsed state on the command objects
  let cmd = captured;
  // Find the deepest subcommand
  while (cmd.commands.some((c) => c.name() === cmd.args[0])) {
    const next = cmd.commands.find((c) => c.name() === cmd.args[0]);
    if (!next) break;
    cmd = next;
  }

  const commandName = cmd.name() !== 'calldata-guard' ? cmd.name() : cmd.args[0] || '';
  const parsedOpts = cmd.optsWithGlobals() as Record<string, unknown>;
  const parsedArgs = cmd.args.filter(
    (a: string) => !commandName || a !== commandName
  );

  return {
    command: commandName,
    args: parsedArgs,
    options: parsedOpts,
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('CLI command parsing', () => {
  // --- Test 1: decode command parsing ---
  describe('decode command', () => {
    it('should parse decode with calldata hex argument', () => {
      const result = parseArgv([
        'decode',
        '0xa9059cbb0000000000000000000000000000000000000000000000000000000000000001',
      ]);
      expect(result.command).toBe('decode');
      expect(result.args[0]).toBe(
        '0xa9059cbb0000000000000000000000000000000000000000000000000000000000000001'
      );
    });

    it('should parse decode with --rpc flag', () => {
      const result = parseArgv([
        'decode',
        '0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
        '--rpc',
        'https://eth-mainnet.g.alchemy.com/v2/demo',
      ]);
      expect(result.command).toBe('decode');
      expect(result.options.rpc).toBe('https://eth-mainnet.g.alchemy.com/v2/demo');
    });

    it('should parse decode with short -r flag', () => {
      const result = parseArgv([
        'decode',
        '0xdeadbeef',
        '-r',
        'http://localhost:8545',
      ]);
      expect(result.command).toBe('decode');
      expect(result.options.rpc).toBe('http://localhost:8545');
    });

    it('should fail when decode has no argument', () => {
      const program = createTestProgram();
      program.exitOverride();
      program.configureOutput({ writeOut: () => {}, writeErr: () => {} });
      expect(() => {
        program.parse(['node', 'calldata-guard', 'decode']);
      }).toThrow();
    });
  });

  // --- Test 2: lookup command parsing ---
  describe('lookup command', () => {
    it('should parse lookup with selector argument', () => {
      const result = parseArgv(['lookup', '0xa9059cbb']);
      expect(result.command).toBe('lookup');
      expect(result.args[0]).toBe('0xa9059cbb');
    });

    it('should parse lookup with selector without 0x prefix', () => {
      const result = parseArgv(['lookup', 'a9059cbb']);
      expect(result.command).toBe('lookup');
      expect(result.args[0]).toBe('a9059cbb');
    });

    it('should fail when lookup has no argument', () => {
      const program = createTestProgram();
      program.exitOverride();
      program.configureOutput({ writeOut: () => {}, writeErr: () => {} });
      expect(() => {
        program.parse(['node', 'calldata-guard', 'lookup']);
      }).toThrow();
    });
  });

  // --- Test 3: CLI --json flag ---
  describe('--json flag', () => {
    it('should parse --json on decode command', () => {
      const result = parseArgv(['decode', '0xa9059cbb', '--json']);
      expect(result.options.json).toBe(true);
    });

    it('should parse --json on lookup command', () => {
      const result = parseArgv(['lookup', '0x23b872dd', '--json']);
      expect(result.options.json).toBe(true);
    });

    it('should default json to false when not provided on decode', () => {
      const result = parseArgv(['decode', '0xa9059cbb']);
      expect(result.options.json).toBeUndefined();
    });

    it('should parse --json on audit command', () => {
      const result = parseArgv(['audit', '--json']);
      expect(result.options.json).toBe(true);
    });

    it('should default json to false on audit', () => {
      const result = parseArgv(['audit']);
      expect(result.options.json).toBeUndefined();
    });
  });
});
