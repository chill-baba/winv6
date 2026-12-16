"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient, isSupabaseConfigured } from "./client";

export interface UseSupabaseDataOptions {
  status?: string;
  category?: string;
  limit?: number;
  orderBy?: string;
  ascending?: boolean;
  enabled?: boolean;
}

export interface UseSupabaseDataResult<T> {
  data: T[];
  loading: boolean;
  error: string | null;
  configured: boolean;
  refetch: () => Promise<void>;
}

/**
 * Client-side React hook for fetching public Supabase data.
 */
export function useSupabaseData<T = Record<string, unknown>>(
  table: string,
  options: UseSupabaseDataOptions = {}
): UseSupabaseDataResult<T> {
  const {
    status = "published",
    category,
    limit = 50,
    orderBy = "created_at",
    ascending = false,
    enabled = true,
  } = options;

  const configured = isSupabaseConfigured();
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState<boolean>(configured && enabled);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!configured || !enabled) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const supabase = createClient();
      let query = supabase.from(table).select("*");

      if (status) query = query.eq("status", status);
      if (category) query = query.eq("category", category);

      query = query.order(orderBy, { ascending }).limit(limit);

      const { data: rows, error: queryError } = await query;

      if (queryError) {
        setError(queryError.message);
      } else {
        setData((rows as T[]) ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch data");
    } finally {
      setLoading(false);
    }
  }, [table, status, category, limit, orderBy, ascending, configured, enabled]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  return { data, loading, error, configured, refetch: fetchData };
}
