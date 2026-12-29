import type {
  AgentMessage,
  Artwork,
  ArtworkHash,
  Certificate,
  Discussion,
  NftAsset,
  Report,
} from "@/lib/domain/types";

export interface Tables {
  artworks: Artwork;
  discussions: Discussion;
  agent_messages: AgentMessage;
  reports: Report;
  artwork_hashes: ArtworkHash;
  certificates: Certificate;
  nft_assets: NftAsset;
}

export type TableName = keyof Tables;

/** The store fills in id, user_id and created_at. */
export type NewRow<T extends TableName> = Omit<Tables[T], "id" | "user_id" | "created_at"> & {
  id?: string;
};

export interface StudioStore {
  /** Rows matching every given column, oldest first. */
  list<T extends TableName>(table: T, where?: Partial<Tables[T]>): Promise<Tables[T][]>;
  get<T extends TableName>(table: T, id: string): Promise<Tables[T] | null>;
  insert<T extends TableName>(table: T, row: NewRow<T>): Promise<Tables[T]>;
  /** Applies the patch only if the row still matches `expect`. Returns null when it does not. */
  update<T extends TableName>(
    table: T,
    id: string,
    patch: Partial<Tables[T]>,
    expect?: Partial<Tables[T]>,
  ): Promise<Tables[T] | null>;

  /** Stores the original file once and returns its path. */
  saveImage(artworkId: string, file: Blob): Promise<string>;
  readImage(path: string): Promise<Blob>;
  /** A signed https URL or a data URL. Both can be handed to the agent backend. */
  imageUrl(path: string): Promise<string>;
}
