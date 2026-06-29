import chalk from 'chalk';

export const LABEL = chalk.cyan.bold;
export const VALUE = chalk.white;
export const DIM = chalk.gray;
export const ERROR = chalk.red.bold;
export const SUCCESS = chalk.green.bold;
export const WARN = chalk.yellow;
export const HIGHLIGHT = chalk.magenta.bold;
export const HEADER = chalk.bold.underline;

export function printLabelValue(label: string, value: string): void {
  console.log(`  ${LABEL(label)}: ${VALUE(value)}`);
}

export function printHeader(text: string): void {
  console.log(`\n${HEADER(text)}`);
}

export function printSubHeader(text: string): void {
  console.log(`  ${chalk.underline(text)}`);
}

export function indent(text: string, spaces = 2): string {
  return ' '.repeat(spaces) + text;
}

export function truncateHex(hex: string, maxLen = 66): string {
  if (hex.length <= maxLen) return hex;
  return hex.slice(0, Math.floor((maxLen - 3) / 2)) + '...' + hex.slice(-Math.floor((maxLen - 3) / 2));
}

export function truncate(str: string, maxLen = 100): string {
  if (str.length <= maxLen) return str;
  return str.slice(0, maxLen - 3) + '...';
}

export function formatAddress(addr: string): string {
  if (addr.length < 42) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}
