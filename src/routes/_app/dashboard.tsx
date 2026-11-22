import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ordersQuery } from "@/lib/data";
import { ageBucket, ageDays, fmtDate, fmtNum, fmtPct, groupBy, LATE_DAYS, percentRecebido, pendente, statusOf } from "@/lib/orders";
import { AlertCircle, ArrowRight, CalendarDays, CheckCircle2, ClipboardList, Clock3, FileSpreadsheet, Package, Percent, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kpi, uniq } from "@/components/OrderBits";

export const Route = createFileRoute("/_app/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Pedidos Chagas" },
      { name: "description", content: "Indicadores de pedidos pendentes e parcialmente recebidos." },
      { property: "og:title", content: "Dashboard — Pedidos Chagas" },
      { property: "og:description", content: "Indicadores de pedidos pendentes e parcialmente recebidos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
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
    open.forEach((o) => buckets[ageBucket(ageDays(o.data_geracao))]?.add(o.numero_pedido));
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
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-5">
        <div>
          <p className="mb-1 text-xs font-medium text-primary">Gestão de Pedidos</p>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">Olá Francisco !</p>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <CalendarDays className="h-4 w-4 shrink-0 text-primary" aria-hidden />
          <time dateTime={new Date().toISOString().slice(0, 10)}>{new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" })}</time>
        </div>
      </header>

      <div className="grid min-w-0 gap-3 border-b border-border/70 pb-5 sm:grid-cols-2 xl:grid-cols-4" aria-label="Filtros do Dashboard">
        <label className="min-w-0 space-y-1.5 text-[11px] font-medium text-muted-foreground">
          <span>Fornecedor</span>
          <select className="field w-full bg-card" value={forn} onChange={(e) => setForn(e.target.value)}><option value="">Todos os fornecedores</option>{uniq(all, "fornecedor").map((f) => <option key={f}>{f}</option>)}</select>
        </label>
        <label className="min-w-0 space-y-1.5 text-[11px] font-medium text-muted-foreground">
          <span>Comprador</span>
          <select className="field w-full bg-card" value={comp} onChange={(e) => setComp(e.target.value)}><option value="">Todos os compradores</option>{uniq(all, "comprador").map((f) => <option key={f}>{f}</option>)}</select>
        </label>
        <label className="min-w-0 space-y-1.5 text-[11px] font-medium text-muted-foreground">
          <span>Data inicial</span>
          <input type="date" className="field w-full min-w-0 bg-card" value={de} onChange={(e) => setDe(e.target.value)} />
        </label>
        <label className="min-w-0 space-y-1.5 text-[11px] font-medium text-muted-foreground">
          <span>Data final</span>
          <input type="date" className="field w-full min-w-0 bg-card" value={ate} onChange={(e) => setAte(e.target.value)} />
        </label>
      </div>

      {isLoading ? <p className="py-8 text-sm text-muted-foreground" role="status">Carregando…</p> : all.length === 0 ? (
        <div className="flex flex-col items-center px-6 py-14 text-center">
          <FileSpreadsheet className="mb-4 h-10 w-10 text-primary" />
          <h2 className="text-lg font-semibold">Nenhum pedido carregado</h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">Importe sua planilha Excel para ver os indicadores e pedidos.</p>
          <Button asChild className="mt-5"><Link to="/importar"><FileSpreadsheet />Importar Excel</Link></Button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Kpi compact icon={<ClipboardList className="h-4 w-4" />} label="Pedidos em aberto" value={fmtNum(s.abertos)} tone="primary" />
            <Kpi compact icon={<AlertCircle className="h-4 w-4" />} label="Em atraso" value={fmtNum(s.atraso)} hint={`Mais de ${LATE_DAYS} dias`} tone="destructive" />
            <Kpi compact icon={<CheckCircle2 className="h-4 w-4" />} label="Entregues" value={fmtNum(s.entregues)} hint="Totalmente recebidos" tone="success" />
            <Kpi compact icon={<Truck className="h-4 w-4" />} label="Aguardando fornecedor" value={fmtNum(s.pend)} hint="Nada recebido" tone="warning" />
            <Kpi compact icon={<Clock3 className="h-4 w-4" />} label="Parcialmente recebidos" value={fmtNum(s.parc)} tone="warning" />
            <Kpi compact icon={<Package className="h-4 w-4" />} label="Peças pendentes" value={fmtNum(s.pecasPend)} />
            <div className="col-span-2 min-w-0"><Kpi compact icon={<Percent className="h-4 w-4" />} label="% de recebimento" value={fmtPct(s.pct)} hint={`${fmtNum(s.rec)} de ${fmtNum(s.sol)} peças`} tone="primary" /></div>
          </div>

          <div className="grid gap-6 border-y border-border/70 py-6 lg:grid-cols-3">
            <section className="min-w-0 lg:col-span-2 lg:border-r lg:border-border/70 lg:pr-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Top 10 fornecedores</h2>
                <span className="text-[11px] text-muted-foreground">Peças em aberto</span>
              </div>
              <div className="space-y-4">
                {s.top.map((t, i) => (
                  <div key={t.nome} className="flex items-start gap-3">
                    <span className="w-4 shrink-0 pt-0.5 text-[10px] text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
                        <span className="min-w-0 max-w-full truncate font-medium" title={t.nome}>{t.nome}</span>
                        <span className="shrink-0 text-muted-foreground"><span className="font-semibold text-foreground">{fmtNum(t.pend)}</span> pç · {t.pedidos} ped.</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-sm bg-muted"><div className="h-full rounded-sm bg-primary" style={{ width: `${(t.pend / maxTop) * 100}%` }} /></div>
                    </div>
                  </div>
                ))}
                {s.top.length === 0 && <p className="py-6 text-sm text-muted-foreground">Sem pedidos em aberto.</p>}
              </div>
            </section>
            <section className="min-w-0">
              <h2 className="text-sm font-semibold">Pedidos por tempo de geração</h2>
              <p className="mt-1 text-[11px] text-muted-foreground">Pedidos em aberto · dias</p>
              <div className="mt-5 space-y-5">
                {s.buckets.map((b, i) => (
                  <div key={b.k}>
                    <div className="mb-2 flex justify-between text-xs"><span className="text-muted-foreground">{b.k} dias</span><span className="font-semibold">{fmtNum(b.n)}</span></div>
                    <div className="h-1.5 overflow-hidden rounded-sm bg-muted"><div className={`h-full rounded-sm ${i === 0 ? "bg-primary" : i === 1 ? "bg-warning" : "bg-destructive"}`} style={{ width: `${(b.n / maxB) * 100}%` }} /></div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <section className="min-w-0">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Pedidos recentes</h2>
              <Button asChild variant="link" size="sm" className="px-0"><Link to="/pedidos">Ver todos<ArrowRight /></Link></Button>
            </div>
            <div className="overflow-x-auto border-y border-border/70">
              <table className="data-table dashboard-table">
                <thead><tr><th>Pedido</th><th>Data</th><th>Fornecedor</th><th>Produto</th><th>Fab</th><th>Pro</th><th>Pec</th><th className="!text-right">Pendente</th><th>Status</th></tr></thead>
                <tbody>
                  {s.recentes.map((o) => {
                    const st = statusOf(o);
                    const late = st !== "Concluído" && ageDays(o.data_geracao) > LATE_DAYS;
                    const cls = st === "Concluído" ? "bg-success/10 text-success" : st === "Parcial" ? "bg-warning/10 text-warning" : "bg-destructive/10 text-destructive";
                    return (
                      <tr key={o.id}>
                        <td className="font-medium"><span className="inline-flex items-center gap-2">{o.numero_pedido}{late && <AlertCircle className="h-3.5 w-3.5 text-destructive" aria-label="Pedido em atraso" />}</span></td>
                        <td className="text-muted-foreground">{fmtDate(o.data_geracao)}</td>
                        <td className="max-w-[200px] truncate" title={o.fornecedor ?? ""}>{o.fornecedor ?? "—"}</td>
                        <td className="max-w-[220px] truncate" title={o.descricao || o.produto}>{o.descricao || o.produto}</td>
                        <td className="text-muted-foreground">{o.fab ?? "—"}</td>
                        <td className="text-muted-foreground">{o.pro ?? "—"}</td>
                        <td className="text-muted-foreground">{o.pec ?? "—"}</td>
                        <td className="num font-medium">{fmtNum(pendente(o.qtd_solicitada, o.qtd_recebida))}</td>
                        <td><span className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-[10px] font-medium ${cls}`}><span className="h-1 w-1 rounded-full bg-current" aria-hidden />{st}</span></td>
                      </tr>
                    );
                  })}
                  {s.recentes.length === 0 && <tr><td colSpan={9} className="py-8 text-center text-muted-foreground">Nenhum pedido encontrado com os filtros atuais.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
