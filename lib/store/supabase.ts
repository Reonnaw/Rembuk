import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/errors";
import type { StudioStore } from "./types";

const BUCKET = "artworks";
const SIGNED_URL_SECONDS = 60 * 60;

function unwrap<D>({ data, error }: { data: D; error: { message: string } | null }) {
  if (error) throw new AppError((t) => t.storage(error.message));
  return data as NonNullable<D>;
}

/** Runs with the artist's own session. Row Level Security limits every call to their rows. */
export function createSupabaseStore(supabase: SupabaseClient, userId: string): StudioStore {
  const files = supabase.storage.from(BUCKET);

  return {
    list: async (table, where = {}) =>
      unwrap(await supabase.from(table).select().match(where).order("created_at")),
    get: async (table, id) =>
      unwrap(await supabase.from(table).select().eq("id", id).maybeSingle()),
    insert: async (table, row) => unwrap(await supabase.from(table).insert(row).select().single()),
    update: async (table, id, patch, expect = {}) =>
      unwrap(
        await supabase
          .from(table)
          .update(patch as object)
          .match({ ...expect, id })
          .select()
          .maybeSingle(),
      ),
    async saveImage(artworkId, file) {
      const path = `${userId}/${artworkId}`;
      unwrap(await files.upload(path, file, { contentType: file.type }));
      return path;
    },
    readImage: async (path) => unwrap(await files.download(path)),
    imageUrl: async (path) =>
      unwrap(await files.createSignedUrl(path, SIGNED_URL_SECONDS)).signedUrl,
  };
}
