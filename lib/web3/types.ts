/**
 * Boundary for the Web3 module. The app only talks to a chain through this
 * interface. Replace the export in ./index.ts to connect a real implementation.
 */
export interface WalletConnection {
  address: string;
  network: string;
}

export interface RegisterHashInput {
  artwork_id: string;
  /** SHA-256, 64 lowercase hex characters. */
  hash: string;
  wallet: WalletConnection;
}

export interface MintArtworkInput {
  artwork_id: string;
  hash: string;
  wallet: WalletConnection;
  name: string;
  description: string;
  license: string;
  /** The original file. Uploading it to IPFS is up to the implementation. */
  image: Blob;
  /** ISO time at which the artist approved this specific mint. */
  approved_at: string;
}

export interface ChainReceipt {
  network: string;
  tx_ref: string;
}

export interface MintReceipt extends ChainReceipt {
  contract_address: string;
  token_id: string;
}

export interface Web3Service {
  /** Records made in "simulated" mode are labelled as such everywhere in the UI. */
  readonly mode: "simulated" | "live";
  connectWallet(): Promise<WalletConnection>;
  registerHash(input: RegisterHashInput): Promise<ChainReceipt>;
  mintArtwork(input: MintArtworkInput): Promise<MintReceipt>;
}
