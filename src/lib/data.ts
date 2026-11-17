import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Order } from "./orders";

export async function fetchAllOrders(): Promise<Order[]> {
  const all: Order[] = [];
  const size = 1000;
  for (let from = 0; ; from += size) {
    const { data, error } = await supabase.from("orders").select("*").order("data_geracao", { ascending: true }).range(from, from + size - 1);
    if (error) throw error;
    all.push(...((data ?? []) as unknown as Order[]));
    if (!data || data.length < size) break;
  }
  return all;
}

export const ordersQuery = queryOptions({ queryKey: ["orders"], queryFn: fetchAllOrders });

export const importsQuery = queryOptions({
  queryKey: ["imports"],
  queryFn: async () => {
    const { data, error } = await supabase.from("imports").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return data ?? [];
  },
});

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  queryFn: async () => {
    const { data } = await supabase.from("app_settings").select("*").eq("id", 1).maybeSingle();
    return data;
  },
});
