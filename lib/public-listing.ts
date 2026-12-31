import { createClient } from "@supabase/supabase-js";
import { parsePayload, type ListingPayload } from "@/lib/domain/listing";
import { supabaseEnv } from "@/lib/env";

export interface PublicListing {
  payload: ListingPayload;
  imageUrl: string | null;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Reads a published listing as an anonymous visitor, also when the artist is signed in, so the
 * artist sees what everyone sees. Null means that no published listing has this ID.
 * Never cached: a withdrawn listing has to disappear at once.
 */
export async function readPublicListing(
  id: string,
  env = supabaseEnv,
): Promise<PublicListing | null> {
  if (!env || !UUID.test(id)) return null;
  const supabase = createClient(env.url, env.key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (url, init) => fetch(url, { ...init, cache: "no-store" }) },
  });
  // Every column is named, because user_id is not readable here.
  const { data, error } = await supabase
    .from("listings")
    .select("id, payload, image_path, status, published_at")
    .eq("id", id)
    .eq("status", "published")
    .maybeSingle();
  if (error) throw new Error(`The listing could not be read: ${error.message}`);
  if (!data) return null;
  const payload = parsePayload(data.payload);
  if (!payload) throw new Error("The listing has an unknown format.");
  return {
    payload,
    imageUrl: data.image_path
      ? supabase.storage.from("listing-images").getPublicUrl(data.image_path).data.publicUrl
      : null,
  };
}
