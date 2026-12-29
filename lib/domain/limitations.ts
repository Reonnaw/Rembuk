/** Product limits shown next to the feature they apply to. Tests check they stay visible. */
export const LIMITATIONS = {
  critique:
    "AI critique is one interpretation, not a verdict. Taste differs, and you know the work better than any model.",
  market:
    "Market notes depend on the sources available and cannot guarantee a sale. Treat hypotheses as questions to test.",
  hash: "A hash identifies this exact file. It does not prove who made the work or who holds the copyright.",
  origin: "No record here, on a blockchain or off it, can show that an uploaded artwork was not taken from someone else.",
  nft: "Owning an NFT is not the same as owning the copyright. Buyers get only the rights your license states.",
  royalties:
    "Resale royalties depend on each marketplace and are not guaranteed. Minting does not guarantee a sale.",
  approval: "REMBUK never changes, publishes or mints your artwork unless you approve that specific step.",
} as const;

export type LimitationId = keyof typeof LIMITATIONS;
