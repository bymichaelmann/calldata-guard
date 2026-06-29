# calldata-guard

**Provenance-aware EVM calldata decoding with collision and signature poisoning detection.**

`calldata-guard` is an embeddable TypeScript library and CLI that decodes EVM calldata and event logs by resolving 4-byte selectors (and 32-byte event topic0 hashes) against a **multi-source, reproducible signature registry**. Unlike traditional calldata decoders that silently pick the first matching signature, calldata-guard returns **all candidate signatures** per selector, ranked by provenance and trust, and explicitly flags collisions, ambiguities, and possible signature poisoning attempts.

## Why calldata-guard?

Most wallets, explorers, and security tools decode calldata by taking a 4-byte selector and looking up the **first** matching function signature — a design that has been exploited repeatedly:

- **Poly Network hack (2021):** A malicious transaction used a custom function to spoof cross-chain bridge messages. A decoder that returns all candidates would have surfaced the anomaly.
- **Calldata phishing:** Attackers register misleading signatures on public directories that collide with common selectors (e.g., `transfer(address,uint256)`), tricking users into signing malicious transactions that appear benign.
- **Selector clashing:** Different function signatures can hash to the same 4-byte selector by chance, leading to incorrect decoding and misinterpretation of transaction intent.

The underlying vulnerability is **find-first-match resolution** — the same bug that invalidates single-source signature databases. calldata-guard fixes this by returning **every** candidate signature per selector, ranked by trust, with explicit collision warnings.

## Features

- **Multi-source registry:** Built from multiple independent open signature sources (ethereum-lists/4bytes, otterscan/topic0, and others), normalized and deduplicated.
- **Provenance tracking:** Every signature carries its source(s), so you know where each candidate came from.
- **Trust model:** Signatures are ranked by trust level:
  - `canonical` — Verified against known ERC standards and curated allowlists.
  - `community` — Found in multiple independent public sources.
  - `low` — Single-source or unverified signatures that may indicate poisoning.
- **Collision detection:** Any selector with >1 distinct canonical signature is flagged as a collision set.
- **Signature poisoning warnings:** When a low-trust signature shadows a canonical standard signature, a `POSSIBLE_POISONING` warning is raised.
- **Reproducible registry:** The entire registry can be rebuilt from source, with checksums and provenance reports for verification.
- **CLI tool:** Decode calldata hex, look up selectors, and generate audit reports.
- **Pure JS, zero native deps:** Bundle-friendly for wallets, extensions, and browser environments.

## Threat Model

| Attack Vector | Description | calldata-guard Mitigation |
|---|---|---|
| **Signature poisoning** | Attacker registers a misleading signature on a public directory (e.g., `approve(bytes32,uint256)` at selector `0x095ea7b3`) so that malicious calldata decodes as a benign function. | Returns all candidates; flags low-trust signatures shadowing canonical ones. |
| **Selector clashing** | Two genuinely different function signatures produce the same 4-byte selector (e.g., different parameter types). | Returns all candidates; marks selector as collision set; generates `SIGNATURE_AMBIGUOUS` warning. |
| **Single-source bias** | A single signature source may be incomplete, incorrect, or compromised. | Combines multiple independent sources; tracks provenance per signature. |

## Usage

### CLI

```bash
# Decode calldata hex
npx calldata-guard decode 0xa9059cbb000000000000000000000000...

# Look up a selector
npx calldata-guard lookup 0x23b872dd

# Decode with JSON output
npx calldata-guard decode 0xa9059cbb --json

# Generate registry provenance report
npx calldata-guard audit
```

### Library

```typescript
import { Registry } from '@calldata-guard/core';

const registry = new Registry();
await registry.load();

// Resolve all candidates for a selector
const candidates = registry.resolveSelector('0x23b872dd');

// Check for collisions
const collision = registry.detectCollision('0x23b872dd');
if (collision) {
  console.warn(`Collision detected: ${collision.candidates.length} candidates`);
}

// Generate audit report
const report = registry.generateAuditReport();
```

## Registry

The signature registry lives at `registry/v1/registry.json` and contains the collated, deduplicated dataset from all sources. A provenance report (`registry/v1/provenance-report.json`) provides per-source counts, collision sets, and integrity checks.

To rebuild the registry:

```bash
./build-registry.sh
```

The build pipeline fetches source data from pinned commits, normalizes signatures via keccak256, deduplicates, and produces a checksummed snapshot. Run `./build-registry.sh --diff` to verify reproducibility against the previous build.

## Installation

```bash
npm install @calldata-guard/core
# or for the CLI
npm install -g @calldata-guard/cli
```

## License

MIT — © 2026 Michael Mann

## Author

Michael Mann — [michaelmann@disroot.org](mailto:michaelmann@disroot.org)
