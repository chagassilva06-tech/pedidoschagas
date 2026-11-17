import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ordersQuery } from "@/lib/data";
import { ageBucket, ageDays, fmtNum, fmtPct, groupBy, percentRecebido, pendente, statusOf } from "@/lib/orders";
import { Kpi, PageHeader, uniq } from "@/components/OrderBits";

export const Route = createFileRoute("/_app/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Gestão de Pedidos" },
      { name: "description", content: "Indicadores de pedidos pendentes e parcialmente recebidos." },
      { property: "og:title", content: "Dashboard — Gestão de Pedidos" },
      { property: "og:description", content: "Indicadores de pedidos pendentes e parcialmente recebidos." },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { data: all = [], isLoading } = useQuery(ordersQuery);
  const [forn, setForn] = useState("");
  const [comp, setComp] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");

  const orders = useMemo(
    () => all.filter((o) => (!forn || o.fornecedor === forn) && (!comp || o.comprador === comp) && (!de || (o.data_geracao ?? "") >= de) && (!ate || (o.data_geracao ?? "") <= ate)),
    [all, forn, comp, de, ate],
  );
  const open = orders.filter((o) => statusOf(o) !== "Concluído");

  const s = useMemo(() => {
    const pedidos = (arr: typeof open) => new Set(arr.map((o) => o.numero_pedido)).size;
    const pend = open.filter((o) => statusOf(o) === "Pendente");
    const parc = open.filter((o) => statusOf(o) === "Parcial");
    const sol = orders.reduce((a, o) => a + Number(o.qtd_solicitada), 0);
    const rec = orders.reduce((a, o) => a + Number(o.qtd_recebida), 0);
    const pecasPend = open.reduce((a, o) => a + pendente(o.qtd_solicitada, o.qtd_recebida), 0);
    const buckets: Record<string, Set<string>> = { "0–30": new Set(), "31–60": new Set(), "61–90": new Set(), "+90": new Set() };
    open.forEach((o) => buckets[ageBucket(ageDays(o.data_geracao))]!.add(o.numero_pedido));
    return {
      abertos: pedidos(open), pend: pedidos(pend), parc: pedidos(parc), sol, rec, pecasPend,
      pct: percentRecebido(sol, rec),
      buckets: Object.entries(buckets).map(([k, v]) => ({ k, n: v.size })),
      top: groupBy(open, "fornecedor").slice(0, 10),
    };
  }, [orders, open]);

  const maxTop = Math.max(1, ...s.top.map((t) => t.pend));
  const maxB = Math.max(1, ...s.buckets.map((b) => b.n));

  return (
    <div>
      <PageHeader title="Gestão de Pedidos" subtitle="Visão geral dos pedidos em aberto" />
      <div className="mb-6 grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <select className="field" value={forn} onChange={(e) => setForn(e.target.value)}><option value="">Todos os fornecedores</option>{uniq(all, "fornecedor").map((f) => <option key={f}>{f}</option>)}</select>
        <select className="field" value={comp} onChange={(e) => setComp(e.target.value)}><option value="">Todos os compradores</option>{uniq(all, "comprador").map((f) => <option key={f}>{f}</option>)}</select>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">De<input type="date" className="field flex-1" value={de} onChange={(e) => setDe(e.target.value)} /></label>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">Até<input type="date" className="field flex-1" value={ate} onChange={(e) => setAte(e.target.value)} /></label>
      </div>

      {isLoading ? <p className="text-muted-foreground">Carregando…</p> : all.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center">
          <p className="text-muted-foreground">Nenhum pedido carregado.</p>
          <Link to="/importar" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">Importar planilha →</Link>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Kpi label="Pedidos em aberto" value={fmtNum(s.abertos)} tone="primary" />
            <Kpi label="Pendentes" value={fmtNum(s.pend)} hint="Nada recebido" tone="destructive" />
            <Kpi label="Parcialmente recebidos" value={fmtNum(s.parc)} tone="warning" />
            <Kpi label="Peças pendentes" value={fmtNum(s.pecasPend)} />
            <Kpi label="% de recebimento" value={fmtPct(s.pct)} hint={`${fmtNum(s.rec)} de ${fmtNum(s.sol)} peças`} />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <section className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
              <h2 className="mb-4 text-sm font-semibold">Top 10 fornecedores — peças em aberto</h2>
              <div className="space-y-3">
                {s.top.map((t) => (
                  <div key={t.nome}>
                    <div className="mb-1 flex justify-between gap-2 text-sm"><span className="truncate">{t.nome}</span><span className="num text-muted-foreground">{fmtNum(t.pend)} pç · {t.pedidos} ped.</span></div>
                    <div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{ width: `${(t.pend / maxTop) * 100}%` }} /></div>
                  </div>
                ))}
                {s.top.length === 0 && <p className="text-sm text-muted-foreground">Sem pedidos em aberto.</p>}
              </div>
            </section>
            <section className="rounded-xl border border-border bg-card p-5">
              <h2 className="mb-4 text-sm font-semibold">Pedidos por tempo de geração</h2>
              <div className="space-y-4">
                {s.buckets.map((b, i) => (
                  <div key={b.k}>
                    <div className="mb-1 flex justify-between text-sm"><span>{b.k} dias</span><span className="num font-medium">{b.n}</span></div>
                    <div className="h-2 rounded-full bg-muted"><div className={`h-2 rounded-full ${i === 0 ? "bg-primary" : i === 1 ? "bg-warning" : "bg-destructive"}`} style={{ width: `${(b.n / maxB) * 100}%` }} /></div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
