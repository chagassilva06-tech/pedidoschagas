import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Moon, Sun, Trash2, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/OrderBits";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/lib/theme";
import { Confirm } from "@/components/ImportHistory";

export const Route = createFileRoute("/_app/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações — Pedidos Chagas" },
      { name: "description", content: "Configurações da gestão de pedidos de compra." },
      { property: "og:title", content: "Configurações — Pedidos Chagas" },
      { property: "og:description", content: "Configurações da gestão de pedidos de compra." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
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
  const { theme, toggle } = useTheme();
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
      <PageHeader title="Configurações" subtitle="Preferências da interface e compradores cadastrados a partir das planilhas importadas." />
      <section className="rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 font-medium"><Sun className="h-4 w-4 text-primary" />Aparência da interface</div>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="text-sm">Modo atual: <b>{theme === "dark" ? "Escuro" : "Claro"}</b></p>
            <p className="text-xs text-muted-foreground">Alterna entre o tema claro e o tema escuro em todo o sistema.</p>
          </div>
          <Button variant="outline" onClick={toggle} aria-label="Alternar modo claro/escuro">
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {theme === "dark" ? "Mudar para modo claro" : "Mudar para modo escuro"}
          </Button>
        </div>
      </section>
      <section className="rounded-xl border border-border bg-card">
        <div className="flex items-center gap-2 border-b border-border p-4 font-medium"><Users className="h-4 w-4 text-primary" />Compradores ({data.length})</div>
        {isLoading ? <p className="p-4 text-sm text-muted-foreground">Carregando…</p> : data.length === 0 ? <p className="p-4 text-sm text-muted-foreground">Nenhum comprador cadastrado.</p> : (
          <ul className="divide-y divide-border">
            {data.map((b) => (
              <li key={b.nome} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>{b.nome} <span className="text-muted-foreground">· {b.itens} itens</span></span>
                <Confirm title={`Excluir o comprador "${b.nome}"?`} desc="O nome será removido de todos os pedidos." okLabel="Excluir" onOk={() => remove(b.nome)}>
                  <Button variant="ghost" size="sm" aria-label={`Excluir ${b.nome}`}><Trash2 className="h-4 w-4 text-destructive" />Excluir</Button>
                </Confirm>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
