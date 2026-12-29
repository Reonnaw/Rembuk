import { NextResponse } from "next/server";
import { sha256Hex } from "@/lib/domain/fingerprint";
import { supabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Hashes the stored original. Row Level Security decides whether the caller may read it. */
export async function POST(request: Request) {
  if (!supabaseEnv) {
    return NextResponse.json({ detail: "Demo mode has no stored files." }, { status: 501 });
  }
  const body = await request.json().catch(() => null);
  const id = body?.artwork_id;
  if (typeof id !== "string" || !UUID.test(id)) {
    return NextResponse.json({ detail: "artwork_id must be a UUID." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims) return NextResponse.json({ detail: "Sign in first." }, { status: 401 });

  const { data: artwork } = await supabase
    .from("artworks")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();
  if (!artwork) return NextResponse.json({ detail: "Artwork not found." }, { status: 404 });

  const { data: file } = await supabase.storage.from("artworks").download(artwork.image_path);
  if (!file) return NextResponse.json({ detail: "The file could not be read." }, { status: 502 });

  return NextResponse.json({ hash: await sha256Hex(await file.arrayBuffer()) });
}
