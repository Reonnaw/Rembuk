import type { Web3Service } from "./types";

const NETWORK = "simulation";
// The zero address, so a simulated wallet can never be mistaken for someone's real one.
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

const reference = () => `simulated-${crypto.randomUUID().slice(0, 8)}`;

/** Stand-in until the Web3 module is connected. Nothing leaves the browser. */
export const simulatedWeb3Service: Web3Service = {
  mode: "simulated",
  connectWallet: async () => ({ address: ZERO_ADDRESS, network: NETWORK }),
  registerHash: async () => ({ network: NETWORK, tx_ref: reference() }),
  mintArtwork: async () => ({
    network: NETWORK,
    tx_ref: reference(),
    contract_address: ZERO_ADDRESS,
    token_id: "simulated",
  }),
};
