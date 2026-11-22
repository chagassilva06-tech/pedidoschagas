import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Circle, ListChecks, Search, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ordersQuery } from "@/lib/data";
import { fmtDate, fmtDateTime, fmtNum, percentRecebido, pendente, statusOf, type Order, type OrderStatus } from "@/lib/orders";
import { Kpi, PageHeader, StatusCell, uniq } from "@/components/OrderBits";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ImportHistory";

export const Route = createFileRoute("/_app/pedidos")({
  head: () => ({
    meta: [
      { title: "Pedidos — Pedidos Chagas" },
      { name: "description", content: "Lista de todos os pedidos com opção de finalizar." },
      { property: "og:title", content: "Pedidos — Pedidos Chagas" },
      { property: "og:description", content: "Lista de todos os pedidos com opção de finalizar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Pedidos,
});

type Filtro = "todos" | OrderStatus;

function Pedidos() {
  const qc = useQueryClient();
  const { data: all = [], isLoading } = useQuery(ordersQuery);
  const [busca, setBusca] = useState("");
  const [forn, setForn] = useState("");
  const [comp, setComp] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [showFinalizados, setShowFinalizados] = useState(true);

  const abertos = all.filter((o) => statusOf(o) !== "Concluído");
  const abertosPorPedido = new Set(abertos.map((o) => o.numero_pedido)).size;
  const finalizadosPorPedido = new Set(all.filter((o) => statusOf(o) === "Concluído").map((o) => o.numero_pedido)).size;

  const filtered = useMemo(() => {
    const b = busca.trim().toLowerCase();
    return all
      .filter((o) => {
        if (filtro !== "todos" && statusOf(o) !== filtro) return false;
        if (filtro === "todos" && !showFinalizados && statusOf(o) === "Concluído") return false;
        if (forn && o.fornecedor !== forn) return false;
        if (comp && o.comprador !== comp) return false;
        if (b) {
          const hay = [o.numero_pedido, o.fornecedor, o.comprador, o.nome_no_pedido, o.fab, o.pro, o.pec, o.produto, o.descricao, o.cod_fabricante]
            .filter(Boolean).join(" ").toLowerCase();
          if (!hay.includes(b)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.data_geracao ?? "").localeCompare(a.data_geracao ?? ""));
  }, [all, busca, forn, comp, filtro, showFinalizados]);

  const finalizar = async (o: Order) => {
    const { error } = await supabase.from("orders").update({ finalizado: true, finalizado_em: new Date().toISOString() }).eq("id", o.id);
    if (error) { toast.error(`Erro ao finalizar: ${error.message}`); return; }
    await supabase.from("order_history").insert({ order_id: o.id, action: "Finalizado manualmente", user_email: (await supabase.auth.getUser()).data.user?.email ?? "" });
    toast.success(`Pedido ${o.numero_pedido} finalizado`);
    qc.invalidateQueries({ queryKey: ["orders"] });
  };

  const reabrir = async (o: Order) => {
    const { error } = await supabase.from("orders").update({ finalizado: false, finalizado_em: null }).eq("id", o.id);
    if (error) { toast.error(`Erro: ${error.message}`); return; }
    toast.success(`Pedido ${o.numero_pedido} reaberto`);
    qc.invalidateQueries({ queryKey: ["orders"] });
  };

  const TH = "px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground border-b border-border whitespace-nowrap";
  const TD = "px-3 py-2 border-b border-border/60 whitespace-nowrap text-sm";

  return (
    <div className="space-y-6">
      <PageHeader title="Pedidos" subtitle="Todos os pedidos importados das planilhas, com Fab, Pro e Pec separados." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Pedidos abertos" value={fmtNum(abertosPorPedido)} hint="Pendente ou Parcial" tone="primary" />
        <Kpi label="Pedidos finalizados" value={fmtNum(finalizadosPorPedido)} hint="Concluídos" tone="destructive" />
        <Kpi label="Linhas em aberto" value={fmtNum(abertos.length)} hint="Itens por pedido" tone="warning" />
        <Kpi label="Linhas finalizadas" value={fmtNum(all.length - abertos.length)} hint="Itens concluídos" />
      </div>

      <div className="card-soft grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex items-center gap-2 text-xs text-muted-foreground"><Search className="h-4 w-4" /><input className="field flex-1" placeholder="Buscar pedido, fornecedor, produto, Fab, Pro, Pec…" value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
        <select className="field" value={forn} onChange={(e) => setForn(e.target.value)} aria-label="Fornecedor"><option value="">Todos os fornecedores</option>{uniq(all, "fornecedor").map((f) => <option key={f}>{f}</option>)}</select>
        <select className="field" value={comp} onChange={(e) => setComp(e.target.value)} aria-label="Comprador"><option value="">Todos os compradores</option>{uniq(all, "comprador").map((f) => <option key={f}>{f}</option>)}</select>
        <div className="flex gap-2">
          <select className="field flex-1" value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)} aria-label="Status">
            <option value="todos">Todos</option><option value="Pendente">Pendentes</option><option value="Parcial">Parciais</option><option value="Concluído">Finalizados</option>
          </select>
          {filtro === "todos" && (
            <Button variant="outline" size="sm" className="shrink-0" onClick={() => setShowFinalizados((v) => !v)}>
              {showFinalizados ? <XCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}Finalizados
            </Button>
          )}
        </div>
      </div>

      <section className="card-soft overflow-hidden">
        <div className="flex items-center justify-between p-5 pb-3">
          <h2 className="text-sm font-semibold"><ListChecks className="mr-2 inline h-4 w-4 text-primary" />{filtered.length} registro(s)</h2>
          <p className="text-xs text-muted-foreground">{fmtNum(abertosPorPedido)} abertos · {fmtNum(finalizadosPorPedido)} finalizados</p>
        </div>
        {isLoading ? <p className="p-5 text-sm text-muted-foreground">Carregando…</p> : filtered.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">Nenhum pedido encontrado com os filtros atuais.</p>
        ) : (
          <div className="max-h-[70vh] overflow-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className={TH}>Data</th><th className={TH}>Pedido</th><th className={TH}>Status</th><th className={TH}>Fornecedor</th><th className={TH}>Comprador</th><th className={TH}>Nome no Pedido</th>
                  <th className={TH}>Fab</th><th className={TH}>Pro</th><th className={TH}>Pec</th><th className={TH}>Produto</th><th className={TH}>Descrição</th><th className={TH}>Cód. Fabricante</th>
                  <th className={TH}>Solicitada</th><th className={TH}>Recebida</th><th className={TH}>Pendente</th><th className={TH}>% Recebido</th><th className={TH}>Status Atual</th><th className={TH}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((o) => {
                  const st = statusOf(o);
                  const finalizado = st === "Concluído";
                  return (
                    <tr key={o.id}>
                      <td className={TD}>{fmtDate(o.data_geracao)}</td>
                      <td className={`${TD} font-medium`}>{o.numero_pedido}</td>
                      <td className={TD}>{o.status_origem ?? "—"}</td>
                      <td className={TD}>{o.fornecedor ?? "—"}</td>
                      <td className={TD}>{o.comprador ?? "—"}</td>
                      <td className={TD}>{o.nome_no_pedido ?? "—"}</td>
                      <td className={TD}>{o.fab ?? "—"}</td>
                      <td className={TD}>{o.pro ?? "—"}</td>
                      <td className={TD}>{o.pec ?? "—"}</td>
                      <td className={TD}>{o.produto}</td>
                      <td className={`${TD} max-w-[220px] truncate`}>{o.descricao ?? "—"}</td>
                      <td className={TD}>{o.cod_fabricante || "—"}</td>
                      <td className={`${TD} num`}>{fmtNum(o.qtd_solicitada)}</td>
                      <td className={`${TD} num`}>{fmtNum(o.qtd_recebida)}</td>
                      <td className={`${TD} num`}>{fmtNum(pendente(o.qtd_solicitada, o.qtd_recebida))}</td>
                      <td className={TD}>{fmtNum(percentRecebido(o.qtd_solicitada, o.qtd_recebida))}%</td>
                      <td className={TD}><StatusCell o={o} /></td>
                      <td className={TD}>
                        {finalizado ? (
                          <div className="flex items-center gap-2">
                            <Button variant="ghost" size="sm" onClick={() => reabrir(o)} title={o.finalizado_em ? `Finalizado em ${fmtDateTime(o.finalizado_em)}` : "Finalizado"}><Circle className="h-4 w-4" />Reabrir</Button>
                            <span className="text-xs text-muted-foreground">{o.finalizado_em ? fmtDateTime(o.finalizado_em) : ""}</span>
                          </div>
                        ) : (
                          <Confirm title={`Finalizar pedido ${o.numero_pedido}?`} desc="O pedido passará para Concluído e deixará de contar como em aberto." okLabel="Finalizar" onOk={() => finalizar(o)}>
                            <Button variant="outline" size="sm"><CheckCircle2 className="h-4 w-4" />Finalizar</Button>
                          </Confirm>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
