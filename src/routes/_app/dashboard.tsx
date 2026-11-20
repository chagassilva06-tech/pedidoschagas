import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ordersQuery } from "@/lib/data";
import { ageBucket, ageDays, fmtDate, fmtNum, fmtPct, groupBy, LATE_DAYS, percentRecebido, pendente, statusOf } from "@/lib/orders";
import { FileSpreadsheet } from "lucide-react";
import { Kpi, PageHeader, uniq } from "@/components/OrderBits";
import { useAuth } from "@/hooks/useAuth";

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

function firstName(email?: string | null) {
  const raw = email?.split("@")[0] ?? "Francisco";
  const cleaned = raw.split(/[._\d]+/).filter((p) => p && p.length > 1)[0] ?? raw;
  return (cleaned || "Francisco").replace(/^./, (c) => c.toUpperCase());
}

function Dashboard() {
  const { data: all = [], isLoading } = useQuery(ordersQuery);
  const [forn, setForn] = useState("");
  const [comp, setComp] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const { user } = useAuth();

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
      atraso: pedidos(open.filter((o) => ageDays(o.data_geracao) > LATE_DAYS)),
      entregues: new Set(orders.filter((o) => statusOf(o) === "Concluído").map((o) => o.numero_pedido)).size,
      recentes: [...orders].sort((a, b) => (b.data_geracao ?? "").localeCompare(a.data_geracao ?? "")).slice(0, 8),
      buckets: Object.entries(buckets).map(([k, v]) => ({ k, n: v.size })),
      top: groupBy(open, "fornecedor").slice(0, 10),
    };
  }, [orders, open]);

  const maxTop = Math.max(1, ...s.top.map((t) => t.pend));
  const maxB = Math.max(1, ...s.buckets.map((b) => b.n));

  return (
    <div>
      <PageHeader
        title={`Olá, ${firstName(user?.email)}!`}
        subtitle={`Gestão de Pedidos — ${new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" })}`}
      />
      <div className="card-soft mb-6 grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
        <select className="field" value={forn} onChange={(e) => setForn(e.target.value)}><option value="">Todos os fornecedores</option>{uniq(all, "fornecedor").map((f) => <option key={f}>{f}</option>)}</select>
        <select className="field" value={comp} onChange={(e) => setComp(e.target.value)}><option value="">Todos os compradores</option>{uniq(all, "comprador").map((f) => <option key={f}>{f}</option>)}</select>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">De<input type="date" className="field flex-1" value={de} onChange={(e) => setDe(e.target.value)} /></label>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">Até<input type="date" className="field flex-1" value={ate} onChange={(e) => setAte(e.target.value)} /></label>
      </div>

      {isLoading ? <p className="text-muted-foreground">Carregando…</p> : all.length === 0 ? (
        <div className="card-soft flex flex-col items-center px-6 py-14 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-primary"><FileSpreadsheet className="h-7 w-7" /></div>
          <h2 className="text-lg font-semibold">Nenhum pedido carregado</h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">Importe sua planilha Excel para ver os indicadores e pedidos.</p>
          <Link to="/importar" className="nav-raised mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"><FileSpreadsheet className="h-4 w-4" />Importar Excel</Link>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label="Pedidos em aberto" value={fmtNum(s.abertos)} tone="primary" />
            <Kpi label="Em atraso" value={fmtNum(s.atraso)} hint={`Mais de ${LATE_DAYS} dias`} tone="destructive" />
            <Kpi label="Entregues" value={fmtNum(s.entregues)} hint="Totalmente recebidos" />
            <Kpi label="Aguardando fornecedor" value={fmtNum(s.pend)} hint="Nada recebido" tone="warning" />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Kpi label="Parcialmente recebidos" value={fmtNum(s.parc)} tone="warning" />
            <Kpi label="Peças pendentes" value={fmtNum(s.pecasPend)} />
            <Kpi label="% de recebimento" value={fmtPct(s.pct)} hint={`${fmtNum(s.rec)} de ${fmtNum(s.sol)} peças`} />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <section className="card-soft p-5 lg:col-span-2">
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
            <section className="card-soft p-5">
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

          <section className="card-soft mt-6 overflow-hidden">
            <div className="flex items-center justify-between p-5 pb-3"><h2 className="text-sm font-semibold">Pedidos recentes</h2><Link to="/pedidos" className="text-xs font-medium text-primary hover:underline">Ver todos →</Link></div>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead><tr><th>Pedido</th><th>Data</th><th>Fornecedor</th><th>Produto</th><th>Fab</th><th>Pro</th><th>Pec</th><th className="!text-right">Pendente</th><th>Status</th></tr></thead>
                <tbody>
                  {s.recentes.map((o) => {
                    const st = statusOf(o);
                    const cls = st === "Concluído" ? "bg-success/15 text-success" : st === "Parcial" ? "bg-warning/20 text-warning" : "bg-destructive/12 text-destructive";
                    return (
                      <tr key={o.id}>
                        <td className="font-medium">{o.numero_pedido}</td>
                        <td className="text-muted-foreground">{fmtDate(o.data_geracao)}</td>
                        <td className="max-w-[200px] truncate">{o.fornecedor ?? "—"}</td>
                        <td className="max-w-[220px] truncate">{o.descricao || o.produto}</td>
                        <td>{o.fab ?? "—"}</td>
                        <td>{o.pro ?? "—"}</td>
                        <td>{o.pec ?? "—"}</td>
                        <td className="num">{fmtNum(pendente(o.qtd_solicitada, o.qtd_recebida))}</td>
                        <td><span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>{st}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
