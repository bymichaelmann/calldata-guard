import { ethers } from 'ethers';
import { type Erc20Info } from './types.js';

// ERC20 event topic hashes
const TOPIC_TRANSFER = ethers.id('Transfer(address,address,uint256)');
const TOPIC_APPROVAL = ethers.id('Approval(address,address,uint256)');

// Canonical ERC20 function selectors
const SELECTOR_TRANSFER = '0xa9059cbb';
const SELECTOR_APPROVE = '0x095ea7b3';
const SELECTOR_TRANSFER_FROM = '0x23b872dd';

/**
 * Canonical selector map for ERC20/721/1155/WETH/Multicall standards.
 */
export const CANONICAL_SELECTORS: Record<string, string[]> = {
  // ERC20
  '0xa9059cbb': ['transfer(address,uint256)'],
  '0x23b872dd': ['transferFrom(address,address,uint256)'],
  '0x095ea7b3': ['approve(address,uint256)'],
  '0x70a08231': ['balanceOf(address)'],
  '0x313ce567': ['decimals()'],
  '0x06fdde03': ['name()'],
  '0x95d89b41': ['symbol()'],
  '0x18160ddd': ['totalSupply()'],
  '0xdd62ed3e': ['allowance(address,address)'],
  '0x40c10f19': ['mint(address,uint256)'],
  '0x42966c68': ['burn(uint256)'],
  '0x79cc6790': ['burnFrom(address,uint256)'],

  // ERC721
  '0x42842e0e': ['safeTransferFrom(address,address,uint256)'],
  '0xb88d4fde': ['safeTransferFrom(address,address,uint256,bytes)'],
  '0xa22cb465': ['setApprovalForAll(address,bool)'],
  '0x081812fc': ['ownerOf(uint256)'],
  '0x6352211e': ['ownerOf(uint256)'],
  '0x2f745c59': ['tokenOfOwnerByIndex(address,uint256)'],
  '0x5b5e139f': ['tokenURI(uint256)'],

  // ERC1155
  '0xf242432a': ['safeTransferFrom(address,address,uint256,uint256,bytes)'],
  '0x2eb2c2d6': ['safeBatchTransferFrom(address,address,uint256[],uint256[],bytes)'],
  '0x00fdd58e': ['balanceOf(address,uint256)'],
  '0x4e1273f4': ['balanceOfBatch(address[],uint256[])'],

  // WETH
  '0xd0e30db0': ['deposit()'],
  '0x2e1a7d4d': ['withdraw(uint256)'],

  // Multicall
  '0x24856bc3': ['multicall(bytes[])'],
  '0x5ae401dc': ['multicall(bytes[])'],
  '0x1fad948c': ['multicall(bytes[],bool)'],
  '0x252dba42': ['aggregate3(tuple[])'],
};

/**
 * Detect ERC20 operations from transaction input data.
 */
export function detectErc20FromInput(data: string, value?: bigint): Erc20Info | null {
  if (!data || data === '0x' || data.length < 10) return null;

  const selector = data.slice(0, 10).toLowerCase();

  switch (selector) {
    case SELECTOR_TRANSFER: {
      const decoded = tryDecodeErc20Transfer(data);
      if (decoded) {
        return {
          operation: 'transfer',
          to: decoded.to,
          value: decoded.value,
        };
      }
      return { operation: 'transfer', to: '0x...', value: '?' };
    }

    case SELECTOR_APPROVE: {
      const decoded = tryDecodeErc20Approve(data);
      if (decoded) {
        return {
          operation: 'approve',
          spender: decoded.spender,
          value: decoded.value,
        };
      }
      return { operation: 'approve', spender: '0x...', value: '?' };
    }

    case SELECTOR_TRANSFER_FROM: {
      const decoded = tryDecodeErc20TransferFrom(data);
      if (decoded) {
        return {
          operation: 'transferFrom',
          from: decoded.from,
          to: decoded.to,
          value: decoded.value,
        };
      }
      return { operation: 'transferFrom', from: '0x...', to: '0x...', value: '?' };
    }

    default:
      return null;
  }
}

/**
 * Detect ERC20 events from receipt logs.
 */
export function detectErc20FromLogs(
  logs: Array<{ topics: string[]; data: string }>,
): Erc20Info[] {
  const results: Erc20Info[] = [];

  for (const log of logs) {
    if (!log.topics || log.topics.length === 0) continue;

    const topic0 = log.topics[0]?.toLowerCase();

    if (topic0 === TOPIC_TRANSFER.toLowerCase()) {
      const from = log.topics[1] ? ethers.getAddress('0x' + log.topics[1].slice(26)) : '0x...';
      const to = log.topics[2] ? ethers.getAddress('0x' + log.topics[2].slice(26)) : '0x...';
      const value = log.data && log.data !== '0x'
        ? ethers.formatUnits(log.data, 18)
        : '0';
      results.push({
        operation: 'transfer',
        from,
        to,
        value,
      });
    } else if (topic0 === TOPIC_APPROVAL.toLowerCase()) {
      const owner = log.topics[1] ? ethers.getAddress('0x' + log.topics[1].slice(26)) : '0x...';
      const spender = log.topics[2] ? ethers.getAddress('0x' + log.topics[2].slice(26)) : '0x...';
      const value = log.data && log.data !== '0x'
        ? ethers.formatUnits(log.data, 18)
        : '0';
      results.push({
        operation: 'approve',
        owner,
        spender,
        value,
      });
    }
  }

  return results;
}

// Raw ABI decoding helpers (no ABI file needed)
const transferAbi = ['function transfer(address to, uint256 amount)'];
const approveAbi = ['function approve(address spender, uint256 amount)'];
const transferFromAbi = ['function transferFrom(address from, address to, uint256 amount)'];

function tryDecodeErc20Transfer(data: string): { to: string; value: string } | null {
  try {
    const iface = new ethers.Interface(transferAbi);
    const decoded = iface.decodeFunctionData('transfer', data);
    return {
      to: ethers.getAddress(decoded[0]),
      value: decoded[1].toString(),
    };
  } catch {
    return null;
  }
}

function tryDecodeErc20Approve(data: string): { spender: string; value: string } | null {
  try {
    const iface = new ethers.Interface(approveAbi);
    const decoded = iface.decodeFunctionData('approve', data);
    return {
      spender: ethers.getAddress(decoded[0]),
      value: decoded[1].toString(),
    };
  } catch {
    return null;
  }
}

function tryDecodeErc20TransferFrom(data: string): { from: string; to: string; value: string } | null {
  try {
    const iface = new ethers.Interface(transferFromAbi);
    const decoded = iface.decodeFunctionData('transferFrom', data);
    return {
      from: ethers.getAddress(decoded[0]),
      to: ethers.getAddress(decoded[1]),
      value: decoded[2].toString(),
    };
  } catch {
    return null;
  }
}
