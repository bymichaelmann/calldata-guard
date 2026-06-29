import { type Interface, type Log } from 'ethers';
import { type DecodedEvent, type DecodedArg } from './types.js';

/**
 * Parse event logs from a transaction receipt.
 *
 * @param logs    - Array of Log objects from a transaction receipt.
 * @param registry - Optional registry (reserved for future topic0 resolution).
 * @param iface   - Optional ethers Interface for ABI decoding.
 * @returns Array of DecodedEvent objects.
 */
export function parseEvents(
  logs: Log[],
  registry?: unknown | null,
  iface?: Interface | null,
): DecodedEvent[] {
  const events: DecodedEvent[] = [];

  for (const log of logs) {
    const topics = log.topics.map((t) => t.toLowerCase());
    const topic0 = topics[0] ?? '';
    const address = log.address;

    let decoded: DecodedEvent | null = null;

    // Try full ABI decoding
    if (iface) {
      try {
        const parsed = iface.parseLog({ topics: log.topics, data: log.data });
        if (parsed) {
          const args: DecodedArg[] = [];
          parsed.fragment.inputs.forEach((input, i) => {
            const rawVal = parsed.args[i];
            args.push({
              name: input.name || `param${i}`,
              value: formatEventArg(rawVal),
              type: input.type,
            });
          });

          decoded = {
            signature: parsed.signature,
            signatureHash: topic0,
            name: parsed.name,
            args,
            address,
            topics,
          };
        }
      } catch {
        // Fall through to raw display
      }
    }

    if (!decoded) {
      // Try to find event name from topic0 in the interface
      let eventName = topic0;
      let eventSignature = '';

      if (iface) {
        try {
          const fragment = iface.getEvent(topic0);
          if (fragment) {
            eventSignature = fragment.format();
            eventName = fragment.name;
          }
        } catch {
          // Unknown event
        }
      }

      const args: DecodedArg[] = [];

      if (log.data && log.data !== '0x') {
        args.push({
          name: 'rawData',
          value: log.data,
          type: 'bytes',
        });
      }

      decoded = {
        signature: eventSignature || topic0,
        signatureHash: topic0,
        name: eventName || 'unknown',
        args,
        address,
        topics,
      };
    }

    events.push(decoded);
  }

  return events;
}

function formatEventArg(val: unknown): string {
  if (val === null || val === undefined) return 'null';
  if (typeof val === 'bigint') {
    const str = val.toString();
    if (str.length > 16) {
      return `${str.slice(0, 8)}...${str.slice(-4)} (${str.length} digits)`;
    }
    return str;
  }
  if (typeof val === 'boolean') return String(val);
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) {
    return `[${val.map((v) => formatEventArg(v)).join(', ')}]`;
  }
  if (typeof val === 'object') {
    try {
      return JSON.stringify(val);
    } catch {
      return String(val);
    }
  }
  return String(val);
}
