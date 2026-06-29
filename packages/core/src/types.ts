import { type TransactionResponse, type TransactionReceipt, type Log } from 'ethers';

export enum TrustLevel {
  CANONICAL = 'canonical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  UNKNOWN = 'unknown',
}

export enum WarningType {
  SIGNATURE_AMBIGUOUS = 'SIGNATURE_AMBIGUOUS',
  POSSIBLE_POISONING = 'POSSIBLE_POISONING',
  DECODE_FAILED = 'DECODE_FAILED',
  UNKNOWN_SELECTOR = 'UNKNOWN_SELECTOR',
}

export interface Candidate {
  signature: string;
  selector: string;
  provenance: string[];
  trust: TrustLevel;
  isCanonical: boolean;
}

export interface CollisionSet {
  selector: string;
  candidates: Candidate[];
  collisions: boolean;
  possiblyPoisoned: boolean;
}

export interface DecodedArg {
  name: string;
  value: string;
  type: string;
}

export interface DecodedCall {
  method: string;
  signature: string;
  selector: string;
  params: DecodedArg[];
}

export interface DecodedEvent {
  signature: string;
  signatureHash: string;
  name: string;
  args: DecodedArg[];
  address: string;
  topics: string[];
}

export interface DecodeResult {
  selector: string;
  candidates: Candidate[];
  warnings: Warning[];
  decodedArgs: Array<{ signature: string; args: DecodedArg[] }>;
  bestGuess: Candidate | null;
}

export interface Warning {
  type: WarningType;
  message: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface Erc20Info {
  operation: 'transfer' | 'approve' | 'transferFrom' | 'unknown';
  from?: string;
  to?: string;
  value?: string;
  owner?: string;
  spender?: string;
  rawValue?: string;
  decimals?: number;
}

export interface GasAnalysis {
  gasUsed: bigint;
  gasLimit: bigint;
  gasPrice: bigint | null;
  effectiveGasPrice: bigint | null;
  maxFeePerGas: bigint | null;
  maxPriorityFeePerGas: bigint | null;
  baseFee: bigint | null;
  priorityFee: bigint | null;
  gasUsedPercent: number;
  gasPriceGwei: string;
  effectiveGasPriceGwei: string;
  baseFeeGwei: string | null;
  priorityFeeGwei: string | null;
  estimatedUsdCost: string | null;
}

export interface DecodedTransaction {
  tx: TransactionResponse;
  receipt: TransactionReceipt | null;
  decodeResult: DecodeResult | null;
  decodedEvents: DecodedEvent[];
  erc20Info: Erc20Info | null;
  gasAnalysis: GasAnalysis | null;
  error?: string;
}

export interface FourByteEntry {
  hex: string;
  text: string;
}
