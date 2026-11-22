import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { FileBarChart, FileSpreadsheet, FileText, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ordersQuery } from "@/lib/data";
import { downloadPdf, downloadPdfRows, exportGrouped, exportOrders, fmtDate, fmtNum, percentRecebido, pendente, statusOf, type Order } from "@/lib/orders";
import { Kpi, PageHeader, uniq } from "@/components/OrderBits";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ImportHistory";

export const Route = createFileRoute("/_app/relatorios")({
  head: () => ({
    meta: [
      { title: "Relatórios — Pedidos Chagas" },
      { name: "description", content: "Relatórios de pedidos pendentes, finalizados e saldo restante." },
      { property: "og:title", content: "Relatórios — Pedidos Chagas" },
      { property: "og:description", content: "Relatórios de pedidos pendentes, finalizados e saldo restante." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Relatorios,
});

type Filtro = "todos" | "pendentes" | "finalizados" | "parciais";

const HEADERS = ["Data", "Pedido", "Fornecedor", "Comprador", "Fab", "Pro", "Pec", "Produto", "Cód. Fab.", "Solicitada", "Recebida", "Pendente", "% Recebido", "Status"];

function rowOf(o: Order): (string | number)[] {
  return [fmtDate(o.data_geracao), o.numero_pedido, o.fornecedor ?? "—", o.comprador ?? "—", o.fab ?? "—", o.pro ?? "—", o.pec ?? "—", o.produto, o.cod_fabricante || "—", o.qtd_solicitada, o.qtd_recebida, pendente(o.qtd_solicitada, o.qtd_recebida), fmtNum(percentRecebido(o.qtd_solicitada, o.qtd_recebida)), statusOf(o)];
}

function Relatorios() {
  const qc = useQueryClient();
  const { data: all = [] } = useQuery(ordersQuery);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busca, setBusca] = useState("");
  const [forn, setForn] = useState("");
  const [comp, setComp] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [enviados, setEnviados] = useState<Set<string>>(new Set());
  const [reenviando, setReenviando] = useState(false);

  const pendentes = all.filter((o) => { const s = statusOf(o); return s === "Pendente" || s === "Parcial"; });
  const parciais = all.filter((o) => statusOf(o) === "Parcial");
  const finalizados = all.filter((o) => statusOf(o) === "Concluído");

  const view = useMemo(() => {
    const b = busca.trim().toLowerCase();
    const base = filtro === "pendentes" ? pendentes : filtro === "finalizados" ? finalizados : filtro === "parciais" ? parciais : all;
    return base.filter((o) => {
      if (forn && o.fornecedor !== forn) return false;
      if (comp && o.comprador !== comp) return false;
      if (de && (o.data_geracao ?? "") < de) return false;
      if (ate && (o.data_geracao ?? "") > ate) return false;
      if (b) {
        const hay = [o.numero_pedido, o.fornecedor, o.comprador, o.nome_no_pedido, o.fab, o.pro, o.pec, o.produto, o.descricao, o.cod_fabricante].filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(b)) return false;
      }
      return true;
    }).sort((a, b) => (b.data_geracao ?? "").localeCompare(a.data_geracao ?? ""));
  }, [all, filtro, busca, forn, comp, de, ate, pendentes, parciais, finalizados]);

  const saldo = useMemo(
    () => parciais.map((o) => ({ o, rest: pendente(o.qtd_solicitada, o.qtd_recebida) })),
    [parciais],
  );

  const stamp = new Date().toISOString().slice(0, 10);

  const exportPdf = () => downloadPdf(`Relatório de pedidos — ${filtro}`, HEADERS, view.map(rowOf));
  const exportXls = () => exportOrders(view, `relatorio_pedidos_${filtro}_${stamp}.xlsx`);

  const reenviar = async () => {
    setReenviando(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const email = u.user?.email ?? "";
      let ok = 0;
      for (const { o } of saldo) {
        const { error } = await supabase.from("order_history").insert({ order_id: o.id, action: "Reenvio de saldo restante solicitado", detail: `Saldo pendente: ${pendente(o.qtd_solicitada, o.qtd_recebida)}`, user_email: email });
        if (!error) ok++;
      }
      setEnviados(new Set(saldo.map(({ o }) => o.id)));
      setReenviando(false);
      toast.success(`${ok} reenvio(s) de saldo registrado(s)`);
      qc.invalidateQueries({ queryKey: ["orders"] });
    } catch {
      setReenviando(false);
      toast.error("Não foi possível registrar os reenvios.");
    }
  };

  const pdfSaldo = () =>
    downloadPdfRows("Reenvio do saldo restante — pedidos parciais", ["Pedido", "Fornecedor", "Produto", "Cód. Fab.", "Solicitada", "Recebida", "Saldo Restante"],
      saldo.map(({ o, rest }) => ({ cells: [o.numero_pedido, o.fornecedor ?? "—", o.produto, o.cod_fabricante || "—", o.qtd_solicitada, o.qtd_recebida, rest], highlight: true })));
  const xlsSaldo = () =>
    exportGrouped(saldo.map(({ o, rest }) => ({ Pedido: o.numero_pedido, Fornecedor: o.fornecedor ?? "", Produto: o.produto, "Cod. Fabricante": o.cod_fabricante, Solicitada: Number(o.qtd_solicitada), Recebida: Number(o.qtd_recebida), "Saldo Restante": rest })), `reenvio_saldo_restante_${stamp}.xlsx`);

  return (
    <div className="space-y-6">
      <PageHeader title="Relatórios" subtitle="Pendentes, finalizados e reenvio do saldo dos parciais — exporte em PDF ou Excel.">
        <Button variant="outline" onClick={exportPdf} disabled={!view.length}><FileText className="h-4 w-4" />Baixar PDF</Button>
        <Button variant="outline" onClick={exportXls} disabled={!view.length}><FileSpreadsheet className="h-4 w-4" />Baixar Excel</Button>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Pedidos pendentes" value={fmtNum(new Set(pendentes.filter((o) => statusOf(o) === "Pendente").map((o) => o.numero_pedido)).size)} hint="Nada recebido" tone="destructive" />
        <Kpi label="Parcialmente recebidos" value={fmtNum(new Set(parciais.map((o) => o.numero_pedido)).size)} hint={`${fmtNum(saldo.reduce((a, s) => a + s.rest, 0))} peças de saldo`} tone="warning" />
        <Kpi label="Pedidos finalizados" value={fmtNum(new Set(finalizados.map((o) => o.numero_pedido)).size)} hint="Concluídos" />
        <Kpi label="Linhas no total" value={fmtNum(all.length)} />
      </div>

      <div className="card-soft grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-5">
        <select className="field" value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)} aria-label="Filtro de relatório">
          <option value="todos">Todos os pedidos</option><option value="pendentes">Pendentes (inclui parciais)</option><option value="parciais">Somente parciais</option><option value="finalizados">Finalizados</option>
        </select>
        <select className="field" value={forn} onChange={(e) => setForn(e.target.value)} aria-label="Fornecedor"><option value="">Todos os fornecedores</option>{uniq(all, "fornecedor").map((f) => <option key={f}>{f}</option>)}</select>
        <select className="field" value={comp} onChange={(e) => setComp(e.target.value)} aria-label="Comprador"><option value="">Todos os compradores</option>{uniq(all, "comprador").map((f) => <option key={f}>{f}</option>)}</select>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">De<input type="date" className="field flex-1" value={de} onChange={(e) => setDe(e.target.value)} /></label>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">Até<input type="date" className="field flex-1" value={ate} onChange={(e) => setAte(e.target.value)} /></label>
      </div>

      <div className="card-soft flex flex-wrap items-center gap-3 p-3">
        <input className="field min-w-[240px] flex-1" placeholder="Buscar pedido, fornecedor, produto, Fab, Pro, Pec…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <span className="text-xs text-muted-foreground"><FileBarChart className="mr-1 inline h-4 w-4" />{view.length} registro(s)</span>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={exportPdf} disabled={!view.length}><FileText className="h-4 w-4" />Baixar PDF</Button>
          <Button variant="outline" size="sm" onClick={exportXls} disabled={!view.length}><FileSpreadsheet className="h-4 w-4" />Baixar Excel</Button>
        </div>
      </div>

      {filtro !== "todos" && (
        <section className="card-soft overflow-hidden">
          <div className="flex items-center justify-between p-5 pb-3">
            <h2 className="text-sm font-semibold">{filtro === "pendentes" ? "Pedidos pendentes" : filtro === "parciais" ? "Pedidos parciais" : "Pedidos finalizados"}</h2>
            <p className="text-xs text-muted-foreground">{view.length} registro(s)</p>
          </div>
          <div className="max-h-[50vh] overflow-auto">
            <table className="data-table">
              <thead><tr>{HEADERS.map((h) => <th key={h} className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground border-b border-border whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody>
                {view.map((o) => (
                  <tr key={o.id}>{rowOf(o).map((c, i) => <td key={i} className={`px-3 py-2 border-b border-border/60 text-sm whitespace-nowrap ${i === 11 ? "num" : ""}`}>{c}</td>)}</tr>
                ))}
                {view.length === 0 && <tr><td colSpan={HEADERS.length} className="px-3 py-6 text-center text-muted-foreground">Nenhum pedido neste filtro.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="card-soft overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
          <div>
            <h2 className="text-sm font-semibold"><Send className="mr-2 inline h-4 w-4 text-primary" />Reenviar saldo restante (parciais)</h2>
            <p className="mt-1 text-xs text-muted-foreground">{saldo.length} pedido(s) parcialmente recebido(s) · {fmtNum(saldo.reduce((a, s) => a + s.rest, 0))} peças pendentes. O reenvio registra a solicitação no histórico do pedido.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Confirm title="Reenviar saldo restante?" desc={`${saldo.length} pedidos parciais terão a solicitação de saldo registrada.`} okLabel="Reenviar" onOk={reenviar}>
              <Button disabled={saldo.length === 0 || reenviando}>{reenviando ? "Reenviando…" : "Reenviar saldo"}</Button>
            </Confirm>
            <Button variant="outline" onClick={pdfSaldo} disabled={!saldo.length}><FileText className="h-4 w-4" />PDF do saldo</Button>
            <Button variant="outline" onClick={xlsSaldo} disabled={!saldo.length}><FileSpreadsheet className="h-4 w-4" />Excel do saldo</Button>
          </div>
        </div>
        <div className="max-h-[40vh] overflow-auto">
          <table className="data-table">
            <thead><tr><th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground border-b border-border">Pedido</th><th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground border-b border-border">Fornecedor</th><th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground border-b border-border">Produto</th><th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground border-b border-border">Solicitada</th><th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground border-b border-border">Recebida</th><th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground border-b border-border num">Saldo Restante</th><th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground border-b border-border">Situação</th></tr></thead>
            <tbody>
              {saldo.map(({ o, rest }) => (
                <tr key={o.id} className={enviados.has(o.id) ? "bg-success/10" : ""}>
                  <td className="px-3 py-2 text-sm font-medium">{o.numero_pedido}</td>
                  <td className="px-3 py-2 text-sm">{o.fornecedor ?? "—"}</td>
                  <td className="px-3 py-2 text-sm">{o.produto}</td>
                  <td className="px-3 py-2 text-sm num">{fmtNum(o.qtd_solicitada)}</td>
                  <td className="px-3 py-2 text-sm num">{fmtNum(o.qtd_recebida)}</td>
                  <td className="px-3 py-2 text-sm num font-semibold text-warning">{fmtNum(rest)}</td>
                  <td className="px-3 py-2 text-xs">{enviados.has(o.id) ? <span className="text-success">Reenviado</span> : <span className="text-muted-foreground">Pendente</span>}</td>
                </tr>
              ))}
              {saldo.length === 0 && <tr><td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">Nenhum pedido parcialmente recebido.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
