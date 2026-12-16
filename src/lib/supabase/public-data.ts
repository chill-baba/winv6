import { createPublicClient } from "./server";

export interface PublicQueryOptions {
  status?: string;
  category?: string;
  limit?: number;
  orderBy?: string;
  ascending?: boolean;
}

export interface PublicDataResult<T> {
  data: T[];
  error: string | null;
  configured: boolean;
}

export interface PublicItemResult<T> {
  data: T | null;
  error: string | null;
  configured: boolean;
}

/**
 * Server-side public data fetcher (SSR / ISR compatible — does not use cookies()).
 * Fetches published records from any Supabase table configured with public SELECT RLS.
 */
export async function getPublicData<T = Record<string, unknown>>(
  table: string,
  options: PublicQueryOptions = {}
): Promise<PublicDataResult<T>> {
  const supabase = createPublicClient();
  if (!supabase) {
    return { data: [], error: null, configured: false };
  }

  const {
    status = "published",
    category,
    limit = 50,
    orderBy = "created_at",
    ascending = false,
  } = options;

  let query = supabase.from(table).select("*");

  if (status) {
    query = query.eq("status", status);
  }
  if (category) {
    query = query.eq("category", category);
  }

  query = query.order(orderBy, { ascending }).limit(limit);

  const { data, error } = await query;

  if (error) {
    return { data: [], error: error.message, configured: true };
  }

  return { data: (data as T[]) ?? [], error: null, configured: true };
}

/**
 * Server-side helper to fetch a single published record by its `slug` column.
 */
export async function getItemBySlug<T = Record<string, unknown>>(
  table: string,
  slug: string,
  options: { status?: string; slugColumn?: string } = {}
): Promise<PublicItemResult<T>> {
  const supabase = createPublicClient();
  if (!supabase) {
    return { data: null, error: null, configured: false };
  }

  const { status = "published", slugColumn = "slug" } = options;

  let query = supabase.from(table).select("*").eq(slugColumn, slug);
  if (status) {
    query = query.eq("status", status);
  }

  const { data, error } = await query.maybeSingle();

  if (error) {
    return { data: null, error: error.message, configured: true };
  }

  return { data: (data as T | null) ?? null, error: null, configured: true };
}

/**
 * Convenience helper for fetching a single section from `site_content` by `section_key`.
 */
export async function getSiteContentByKey<T = Record<string, unknown>>(
  sectionKey: string
): Promise<PublicItemResult<T>> {
  return getItemBySlug<T>("site_content", sectionKey, {
    slugColumn: "section_key",
    status: "published",
  });
}
