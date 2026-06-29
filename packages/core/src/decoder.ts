import { ethers, type Interface, type Result } from 'ethers';
import {
  type Candidate,
  type DecodedArg,
  type DecodeResult,
  type Warning,
  WarningType,
} from './types.js';
import { type Registry } from './registry.js';
import { resolveSelector, generateWarnings, bestGuess } from './resolver.js';

/**
 * Try to decode calldata using an ABI interface.
 * Returns the decoded method and arguments on success, null otherwise.
 */
function tryAbiDecode(
  data: string,
  value: bigint,
  iface: Interface,
): { signature: string; args: DecodedArg[] } | null {
  try {
    const desc = iface.parseTransaction({ data, value });
    if (!desc) return null;

    const args: DecodedArg[] = [];
    desc.fragment.inputs.forEach((input, i) => {
      const rawVal = desc.args[i];
      args.push({
        name: input.name || `param${i}`,
        value: formatParam(rawVal, input.type),
        type: input.type,
      });
    });

    return {
      signature: desc.signature,
      args,
    };
  } catch {
    return null;
  }
}

/**
 * Decode transaction input data.
 *
 * @param data  - Raw transaction input data (hex).
 * @param value - Transaction value (in wei).
 * @param registry - Optional registry for selector resolution.
 * @param iface - Optional ethers Interface for ABI decoding.
 * @returns DecodeResult with candidate signatures, warnings, and best guess.
 */
export function decodeCalldata(
  data: string,
  value: bigint,
  registry?: Registry | null,
  iface?: Interface | null,
): DecodeResult {
  const emptyHex = '0x';
  const emptyResult: DecodeResult = {
    selector: emptyHex,
    candidates: [],
    warnings: [],
    decodedArgs: [],
    bestGuess: null,
  };

  if (!data || data === emptyHex || data.length < 10) {
    return emptyResult;
  }

  const selector = data.slice(0, 10).toLowerCase();
  let candidates: Candidate[] = [];
  const warnings: Warning[] = [];
  const decodedArgs: Array<{ signature: string; args: DecodedArg[] }> = [];

  // Try ABI decode first if interface provided
  if (iface) {
    const abiDecoded = tryAbiDecode(data, value, iface);
    if (abiDecoded) {
      decodedArgs.push({
        signature: abiDecoded.signature,
        args: abiDecoded.args,
      });
    }
  }

  // Resolve from registry if provided
  if (registry) {
    candidates = resolveSelector(selector, registry);
    const selectorWarnings = generateWarnings(selector, candidates);
    warnings.push(...selectorWarnings);
  }

  // If we have ABI decoded args but no registry candidates, construct a synthetic candidate
  if (candidates.length === 0 && decodedArgs.length > 0) {
    candidates.push({
      signature: decodedArgs[0].signature,
      selector,
      provenance: ['abi'],
      trust: 'canonical' as any,
      isCanonical: true,
    });
  }

  const resultWarnings: Warning[] = [];
  // If registry returned nothing and no ABI decoded, warn
  if (candidates.length === 0 && decodedArgs.length === 0) {
    resultWarnings.push({
      type: WarningType.UNKNOWN_SELECTOR,
      message: `Unknown selector: ${selector}. No matching signatures found.`,
      severity: 'warning',
    });
  }

  resultWarnings.push(...warnings);

  const guess = bestGuess(candidates);

  return {
    selector,
    candidates,
    warnings: resultWarnings,
    decodedArgs,
    bestGuess: guess,
  };
}

/**
 * Format a decoded parameter value nicely.
 */
function formatParam(val: unknown, solidityType: string): string {
  if (val === null || val === undefined) return 'null';
  if (typeof val === 'bigint') {
    if (solidityType.startsWith('uint256') || solidityType === 'uint') {
      const str = val.toString();
      if (str.length > 12) {
        return `${str.slice(0, 6)}...${str.slice(-4)} (${str.length} digits)`;
      }
      return str;
    }
    return val.toString();
  }
  if (typeof val === 'boolean') return String(val);
  if (typeof val === 'string') return val;
  if (typeof val === 'number') return String(val);
  if (Array.isArray(val)) {
    return `[${val.map((v) => formatParam(v, '')).join(', ')}]`;
  }
  if (typeof val === 'object' && val !== null) {
    try {
      if (typeof (val as Result).toArray === 'function') {
        const arr = (val as Result).toArray();
        return `(${arr.map((v: unknown) => formatParam(v, '')).join(', ')})`;
      }
    } catch {
      return JSON.stringify(val);
    }
    return JSON.stringify(val);
  }
  return String(val);
}
