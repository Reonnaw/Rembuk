const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabaseEnv = url && key ? { url, key } : null;

/** Without Supabase, accounts are a local cookie and data stays in the browser. */
export const isDemoAccount = supabaseEnv === null;

export const apiUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || null;
