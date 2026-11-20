import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/OrderBits";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações — Gestão de Pedidos" },
      { name: "description", content: "Configurações da gestão de pedidos de compra." },
      { property: "og:title", content: "Configurações — Gestão de Pedidos" },
      { property: "og:description", content: "Configurações da gestão de pedidos de compra." },
    ],
  }),
  component: Configuracoes,
});

async function fetchBuyers() {
  const m = new Map<string, number>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("orders").select("comprador").not("comprador", "is", null).range(from, from + 999);
    if (error) throw error;
    (data ?? []).forEach((o) => o.comprador && m.set(o.comprador, (m.get(o.comprador) ?? 0) + 1));
    if (!data || data.length < 1000) break;
  }
  return [...m.entries()].map(([nome, itens]) => ({ nome, itens })).sort((a, b) => a.nome.localeCompare(b.nome));
}

function Configuracoes() {
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ["orders", "buyers"], queryFn: fetchBuyers });
  const remove = async (nome: string) => {
    if (!confirm(`Excluir o comprador "${nome}"? O nome será removido dos pedidos.`)) return;
    const { error } = await supabase.from("orders").update({ comprador: null }).eq("comprador", nome);
    if (error) { toast.error(error.message); return; }
    toast.success("Comprador excluído");
    qc.invalidateQueries({ queryKey: ["orders"] });
  };
  return (
    <div className="space-y-6">
      <PageHeader title="Configurações" subtitle="Compradores cadastrados a partir das planilhas importadas." />
      <section className="rounded-xl border border-border bg-card">
        <div className="flex items-center gap-2 border-b border-border p-4 font-medium"><Users className="h-4 w-4 text-primary" />Compradores ({data.length})</div>
        {isLoading ? <p className="p-4 text-sm text-muted-foreground">Carregando…</p> : data.length === 0 ? <p className="p-4 text-sm text-muted-foreground">Nenhum comprador cadastrado.</p> : (
          <ul className="divide-y divide-border">
            {data.map((b) => (
              <li key={b.nome} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>{b.nome} <span className="text-muted-foreground">· {b.itens} itens</span></span>
                <Button variant="ghost" size="sm" onClick={() => remove(b.nome)} aria-label={`Excluir ${b.nome}`}><Trash2 className="h-4 w-4 text-destructive" />Excluir</Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
