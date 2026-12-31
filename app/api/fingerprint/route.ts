import { NextResponse } from "next/server";
import { sha256Hex } from "@/lib/domain/fingerprint";
import { supabaseEnv } from "@/lib/env";
import { getText } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Hashes the stored original. Row Level Security decides whether the caller may read it. */
export async function POST(request: Request) {
  const text = (await getText()).fingerprintApi;
  if (!supabaseEnv) {
    return NextResponse.json({ detail: text.demo }, { status: 501 });
  }
  const body = await request.json().catch(() => null);
  const id = body?.artwork_id;
  if (typeof id !== "string" || !UUID.test(id)) {
    return NextResponse.json({ detail: text.invalidId }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims) return NextResponse.json({ detail: text.signIn }, { status: 401 });

  const { data: artwork } = await supabase
    .from("artworks")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();
  if (!artwork) return NextResponse.json({ detail: text.notFound }, { status: 404 });

  const { data: file } = await supabase.storage.from("artworks").download(artwork.image_path);
  if (!file) return NextResponse.json({ detail: text.unreadable }, { status: 502 });

  return NextResponse.json({ hash: await sha256Hex(await file.arrayBuffer()) });
}
