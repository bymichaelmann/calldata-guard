import { type Provider, Contract } from 'ethers';

export const KNOWN_DECIMALS: Record<string, number> = {
  // ── Major stablecoins ──────────────────────────────────────────
  '0xdac17f958d2ee523a2206206994597c13d831ec7': 6,   // USDT
  '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48': 6,   // USDC
  '0x6b175474e89094c44da98b954eedeac495271d0f': 18,  // DAI
  '0x4fabb145d64652a948d72533023f6e7a623c7c53': 18,  // BUSD
  '0x57ab1ec28d129707052df4df418d58a2d46d5f51': 18,  // sUSD
  '0x0000000000085d4780b73119b644ae5ecd22b376': 18,  // TUSD
  '0x8e870d67f660d95d5be530380d0ec0bd388289e1': 18,  // USDP
  '0x853d955acef822db058eb8505911ed77f175b99e': 18,  // FRAX
  '0x956f47f50a910163d8bf957cf5846d573e7f87ca': 18,  // FEI
  '0x99d8a9c45b2eca8864373a26d1459e3dff1e17f3': 18,  // MIM

  // ── Major blue-chip tokens ─────────────────────────────────────
  '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2': 18,  // WETH
  '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599': 8,   // WBTC
  '0x514910771af9ca656af840dff83e8264ecf986ca': 18,  // LINK
  '0x7fc66500c84a76ad7e9c93437bfc5ac33e2ddae9': 18,  // AAVE
  '0x1f9840a85d5af5bf1d1762f925bdaddc4201f984': 18,  // UNI
  '0x9f8f72aa9304c8b593d555f12ef6589cc3a579a2': 18,  // MKR
  '0x6810e776880c02933d47db1b9fc05908e5386b96': 18,  // GNO
  '0xba100000625a3754423978a60c9317c58a424e3d': 18,  // BAL
  '0x0bc529c00c6401aef6d220be8c6ea1667f6ad93e': 18,  // YFI
  '0xc18360217d8f7ab5e7c516566761ea12ce7f9d72': 18,  // ENS
  '0x4e15361fd6b4bb609fa63c81a2be19d873717165': 18,  // FTM
  '0x967da4048cd07ab37855c090aaf366e4ce1b9f48': 18,  // OCEAN
  '0xaaaebe6fe48e54f431b0c390cfaf0b017d09d42d': 18,  // CEL
  '0x0d8775f648430679a709e98d2b0cb6250d2887ef': 18,  // BAT
  '0xd533a949740bb3306d119cc777fa900ba034cd52': 18,  // CRV
  '0x3845badade8e6dff049820680d1f14bd3903a5d0': 18,  // SAND
  '0xbb0e17ef65f82ab018d8edd776e8dd940327b28b': 18,  // AXS
  '0xa1faa15655befa5457cf5142da5b2bdcec7a48c4': 18,  // ALCX
  '0x3432b6a60d23ca0dfca7761b7ab56459d9c964d0': 18,  // FXS

  // ── L2 tokens ──────────────────────────────────────────────────
  '0x4200000000000000000000000000000000000042': 18,  // OP
  '0x5a98fcbea516cf06857215779fd812ca3bef1b32': 18,  // LDO

  // ── Liquid staking ─────────────────────────────────────────────
  '0xae7ab96520de3a18e5e111b5eaab095312d7fe84': 18,  // stETH
  '0x7f39c581f595b53c5cb19bd0b3f8da6c935e2ca0': 18,  // wstETH
  '0x5e8422345238f34275888049021821e8e08caa1f': 18,  // frxETH
  '0xac3e018457b222d931144587a95a21d948e7f7e0': 18,  // sfrxETH
  '0xc0c293ce456ff0ed870add98a0828dd4d2903dbf': 18,  // AURA
  '0x3b484b82567a09e2588a13d54d032153f0c0aee0': 18,  // cbETH
  '0xbe9895146f7af43049ca1c1ae358b0541ea49704': 18,  // rETH

  // ── Meme / retail ──────────────────────────────────────────────
  '0x95ad61b0a150d79219dcf64e1e6cc01f0b64c4ce': 18,  // SHIB
  '0x6982508145454ce325ddbe47a25d4ec3d2311933': 18,  // PEPE
  '0x9381133b48831f4d74dddb67cc2ba1f927eeaef4': 18,  // FLOKI
  '0xd1d2eb1b1e90b638588728b4130137d262c87cae': 18,  // GALA
  '0x5283d291dbcf85356a21ba090e6db59121208b44': 18,  // BLUR
  '0x3506424f91fd33084466f402d5d97f05f8e3b4af': 18,  // CHZ
  '0xc944e90c64b2c07662a292be6244bdf05cda44a7': 18,  // GRT
  '0x0f5d2fb29fb7d3cfee444a200298f468908cc942': 18,  // MANA
  '0x7d1afa7b718fb893db30a3abc0cfc608aacfebb0': 18,  // MATIC
};

/**
 * Resolve the number of decimals for a given token address.
 *
 * First checks the KNOWN_DECIMALS map; if not found and a provider is given,
 * it calls `decimals()` on-chain. Falls back to 18 if undetermined.
 */
export async function getTokenDecimals(
  address: string,
  provider?: Provider | null,
): Promise<number> {
  const addr = address.toLowerCase();

  const known = KNOWN_DECIMALS[addr];
  if (known !== undefined) {
    return known;
  }

  if (provider) {
    try {
      const abi = ['function decimals() view returns (uint8)'];
      const contract = new Contract(addr, abi, provider);
      const decimals: bigint = await contract.decimals();
      return Number(decimals);
    } catch {
      // fall through
    }
  }

  return 18;
}
