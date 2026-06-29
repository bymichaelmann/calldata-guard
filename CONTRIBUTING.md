# Contributing to calldata-guard

Thank you for your interest in contributing to calldata-guard! This project aims to make EVM calldata decoding safer and more transparent through provenance-aware, multi-source signature resolution.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Setup](#development-setup)
- [Project Structure](#project-structure)
- [Testing](#testing)
- [Registry Build Pipeline](#registry-build-pipeline)
- [Adding a Signature Source](#adding-a-signature-source)
- [Pull Request Guidelines](#pull-request-guidelines)
- [Reporting Issues](#reporting-issues)

## Code of Conduct

This project follows a **no-asshole policy**. Be respectful, constructive, and collaborative. Harassment, discrimination, and personal attacks will not be tolerated.

## Getting Started

1. **Fork** the repository on GitHub.
2. **Clone** your fork:
   ```bash
   git clone https://github.com/your-username/calldata-guard.git
   cd calldata-guard
   ```
3. **Install dependencies:**
   ```bash
   npm install
   ```
4. **Build the project:**
   ```bash
   npm run build
   ```
5. **Run tests:**
   ```bash
   npx vitest run
   ```

## Development Setup

**Requirements:**
- Node.js >= 20.0.0
- npm >= 9.0.0

**Recommended tools:**
- Visual Studio Code with ESLint and Prettier extensions
- TypeScript 5.5+

## Project Structure

```
calldata-guard/
├── packages/
│   ├── core/          # Core decoding engine and types
│   │   └── src/
│   │       ├── types.ts      # Shared type definitions
│   │       ├── registry.ts   # Registry loading and resolution
│   │       ├── trust.ts      # Trust scoring logic
│   │       └── decimals.ts   # ERC20 decimal resolution
│   ├── cli/           # CLI tool (commander-based)
│   │   └── src/
│   │       ├── index.ts      # Entry point and command definitions
│   │       ├── decode.ts     # decode command implementation
│   │       ├── lookup.ts     # lookup command implementation
│   │       ├── audit.ts      # audit command implementation
│   │       ├── registry.ts   # Registry client for CLI
│   │       └── display.ts    # Terminal formatting utilities
│   └── registry/      # Registry build pipeline
│       └── src/
│           ├── build.ts          # Main pipeline
│           ├── normalize.ts      # Signature normalization
│           ├── collate.ts        # Collation and deduplication
│           ├── checksum.ts       # Checksum computation
│           ├── report.ts         # Audit report generation
│           ├── types.ts          # Registry-specific types
│           └── sources/
│               ├── fourbytes.ts  # ethereum-lists/4bytes parser
│               └── topic0.ts     # otterscan/topic0 parser
├── registry/
│   └── v1/
│       ├── registry.json           # Collated registry dataset
│       ├── provenance-report.json  # Audit report
│       └── snapshots/              # Reproducibility snapshots
├── tests/
│   ├── core.test.ts        # Core registry and decoding tests
│   ├── cli.test.ts         # CLI command parsing tests
│   ├── registry.test.ts    # Registry utility tests
│   └── fixtures/           # Test fixtures (collision sets, etc.)
├── vitest.config.ts
├── build-registry.sh
└── package.json
```

## Testing

We use **vitest** for all testing. Tests should run fully offline without network dependencies.

```bash
# Run all tests
npx vitest run

# Run tests in watch mode
npx vitest

# Run a specific test file
npx vitest run tests/core.test.ts

# Run tests with coverage
npx vitest run --coverage
```

When adding new features, please include tests that cover:
- Normal and edge-case inputs
- Collision and ambiguity scenarios
- Offline/non-network execution paths

## Registry Build Pipeline

The registry is built from multiple open public signature sources to ensure completeness and detect collisions. See [`build-registry.sh`](build-registry.sh) for the full pipeline.

**To rebuild the registry:**
```bash
./build-registry.sh
```

**To verify reproducibility:**
```bash
./build-registry.sh --diff
```

The pipeline:
1. Fetches source data from pinned Git commits (ethereum-lists/4bytes, otterscan/topic0)
2. Parses and normalizes each signature
3. Computes selectors (keccak256 first 4 bytes for functions, first 32 bytes for events)
4. Collates and deduplicates per selector
5. Detects collision sets and potential poisoning
6. Generates a provenance audit report
7. Creates a checksummed snapshot for reproducibility verification

## Adding a Signature Source

To add a new signature source:

1. Create a parser in `packages/registry/src/sources/` (see `fourbytes.ts` or `topic0.ts` for examples).
2. Integrate it into `packages/registry/src/build.ts` in the pipeline steps.
3. Add the source name to the registry metadata in `build.ts`.
4. Update the CI workflow if the source needs additional setup.
5. Rebuild the registry and verify the diff.

## Pull Request Guidelines

1. **Keep PRs focused.** One feature or fix per PR.
2. **Write tests.** New features must include tests; bug fixes must include a regression test.
3. **Run the full test suite** before submitting: `npx vitest run`
4. **Rebuild the registry** if modifying the registry pipeline: `./build-registry.sh`
5. **Update documentation** if changing public API or CLI behavior.
6. **Follow existing code style.** The project uses TypeScript strict mode with NodeNext module resolution.

**PR checklist:**
- [ ] Tests pass (`npx vitest run`)
- [ ] New tests added (if applicable)
- [ ] Registry rebuilt (if pipeline changed)
- [ ] Documentation updated (if API changed)
- [ ] Code compiles without errors (`npm run build`)
- [ ] No new `any` types introduced

## Reporting Issues

- **Security vulnerabilities:** Email [michaelmann@disroot.org](mailto:michaelmann@disroot.org) with details. Do not open a public issue.
- **Bug reports:** Include the version, reproduction steps, expected behavior, and actual behavior.
- **Feature requests:** Describe the use case and how it fits the project's goals.

Thank you for helping make calldata decoding safer for everyone!
