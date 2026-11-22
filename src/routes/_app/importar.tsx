import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BarChart3, Download, FileSpreadsheet, Upload, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { COLUMNS, downloadTemplate, fmtDate, fmtDateTime, fmtNum, parseRows, readWorkbook, type ParseResult } from "@/lib/orders";
import { importsQuery } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { Kpi, PageHeader } from "@/components/OrderBits";
import { Confirm, ImportHistory } from "@/components/ImportHistory";

export const Route = createFileRoute("/_app/importar")({
  head: () => ({
    meta: [
      { title: "Importação — Pedidos Chagas" },
      { name: "description", content: "Importe a planilha Excel de pedidos de compra." },
      { property: "og:title", content: "Importação — Pedidos Chagas" },
      { property: "og:description", content: "Importe a planilha Excel de pedidos de compra." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Importar,
});

function Importar() {
  const qc = useQueryClient();
  const refHeader = useRef<HTMLInputElement>(null);
  const refDrop = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ imported: number; created: number; updated: number; errors: number } | null>(null);
  const { data: imports = [] } = useQuery(importsQuery);

  const hoje = new Date().toISOString().slice(0, 10);
  const totalHoje = imports.filter((i) => String(i.created_at).slice(0, 10) === hoje).length;
  const porDia = new Map<string, number>();
  imports.forEach((i) => { const d = String(i.created_at).slice(0, 10); porDia.set(d, (porDia.get(d) ?? 0) + 1); });
  const dias = [...porDia.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14);

  const onFile = async (f?: File) => {
    if (!f) return;
    setResult(null);
    try {
      const raw = await readWorkbook(f);
      setFile(f);
      setParsed(parseRows(raw));
    } catch {
      toast.error("Não foi possível ler o arquivo. Use o formato .xlsx.");
    }
  };
  const cancel = () => { setFile(null); setParsed(null); if (refDrop.current) refDrop.current.value = ""; };

  const run = async () => {
    if (!parsed || !file) return;
    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const email = u.user?.email ?? "";
      const { data: imp, error } = await supabase.from("imports").insert({ file_name: file.name, user_email: email, total_rows: parsed.totalLinhas }).select().single();
      if (error) throw error;

      const existing = new Map<string, { id: string; qtd_recebida: number; qtd_solicitada: number }>();
      for (let from = 0; ; from += 1000) {
        const { data } = await supabase.from("orders").select("id,numero_pedido,produto,cod_fabricante,qtd_recebida,qtd_solicitada").range(from, from + 999);
        (data ?? []).forEach((o) => existing.set(`${o.numero_pedido}|${o.produto}|${o.cod_fabricante}`, o));
        if (!data || data.length < 1000) break;
      }

      const errors = [...parsed.errors];
      let created = 0, updated = 0, imported = 0;
      const now = new Date().toISOString();
      for (let i = 0; i < parsed.rows.length; i += 500) {
        const chunk = parsed.rows.slice(i, i + 500).map((r) => ({ ...r, import_id: imp.id, updated_at: now }));
        const { data, error: e } = await supabase.from("orders").upsert(chunk, { onConflict: "numero_pedido,produto,cod_fabricante" }).select("id,numero_pedido,produto,cod_fabricante,qtd_recebida,qtd_solicitada");
        if (e) { errors.push({ linha: i + 2, erro: `Lote não importado: ${e.message}` }); continue; }
        const hist = (data ?? []).flatMap((o) => {
          const prev = existing.get(`${o.numero_pedido}|${o.produto}|${o.cod_fabricante}`);
          if (!prev) { created++; return [{ order_id: o.id, action: "Criado via importação", detail: `Solicitada ${o.qtd_solicitada}, recebida ${o.qtd_recebida}`, user_email: email }]; }
          updated++;
          if (Number(prev.qtd_recebida) !== Number(o.qtd_recebida) || Number(prev.qtd_solicitada) !== Number(o.qtd_solicitada))
            return [{ order_id: o.id, action: "Atualizado via importação", detail: `Recebida ${prev.qtd_recebida} → ${o.qtd_recebida}; solicitada ${prev.qtd_solicitada} → ${o.qtd_solicitada}`, user_email: email }];
          return [];
        });
        imported += data?.length ?? 0;
        if (hist.length) await supabase.from("order_history").insert(hist);
      }
      await supabase.from("imports").update({ imported, created_count: created, updated_count: updated, errors }).eq("id", imp.id);
      setResult({ imported, created, updated, errors: errors.length });
      toast.success(`${imported} registros importados`);
      setFile(null); setParsed(null);
      qc.invalidateQueries({ queryKey: ["orders"] }); qc.invalidateQueries({ queryKey: ["imports"] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Importação de planilha" subtitle="Envie o arquivo .xlsx no formato padrão. Pedidos existentes são atualizados, sem duplicar.">
        <Button variant="outline" onClick={downloadTemplate}><Download className="h-4 w-4" />Modelo de planilha (.xlsx)</Button>
        <Button onClick={() => refHeader.current?.click()}><Upload className="h-4 w-4" />Carregar planilha</Button>
        <input ref={refHeader} type="file" accept=".xlsx,.xls" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-3">
        <Kpi label="Planilhas carregadas hoje" value={fmtNum(totalHoje)} hint={`em ${fmtDate(hoje)}`} tone="primary" />
        <Kpi label="Total de importações" value={fmtNum(imports.length)} />
        <Kpi label="Última importação" value={imports[0] ? fmtDateTime(imports[0].created_at) : "—"} {...(imports[0]?.file_name ? { hint: imports[0].file_name } : {})} />
      </div>

      {dias.length > 0 && (
        <section className="card-soft p-5">
          <h2 className="mb-4 text-sm font-semibold"><BarChart3 className="mr-2 inline h-4 w-4 text-primary" />Planilhas carregadas por dia</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {dias.map(([d, n]) => (
              <div key={d} className="rounded-lg border border-border bg-background p-3 text-sm">
                <p className="text-xs text-muted-foreground">{fmtDate(d)}{d === hoje ? " (hoje)" : ""}</p>
                <p className="num mt-1 text-xl font-semibold">{fmtNum(n)}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center"
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files?.[0]); }}>
        <FileSpreadsheet className="mx-auto h-10 w-10 text-primary" />
        <p className="mt-3 text-sm text-muted-foreground">Arraste a planilha aqui ou</p>
        <Button className="mt-3" onClick={() => refDrop.current?.click()}><Upload className="h-4 w-4" />Selecionar arquivo</Button>
        <input ref={refDrop} type="file" accept=".xlsx,.xls" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        <p className="mt-4 text-xs text-muted-foreground">Colunas: {COLUMNS.join(" · ")}</p>
      </div>

      {result && (
        <div className="rounded-xl border border-primary/40 bg-accent p-4 text-sm">
          Importação concluída: <b>{result.imported}</b> registros ({result.created} novos, {result.updated} atualizados) · <span className={result.errors ? "text-destructive" : ""}>{result.errors} erro(s)</span>
        </div>
      )}

      {parsed && file && (
        <section className="rounded-xl border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
            <div className="text-sm">
              <p className="font-medium">{file.name}</p>
              <p className="text-muted-foreground">{parsed.totalLinhas} linhas · {parsed.rows.length} registros após unificar · {parsed.duplicadosUnificados} duplicados somados · <span className={parsed.errors.length ? "text-destructive" : ""}>{parsed.errors.length} erro(s)</span></p>
              {parsed.missingColumns.length > 0 && <p className="mt-1 text-destructive">Colunas não encontradas: {parsed.missingColumns.join(", ")}</p>}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={cancel} disabled={busy}><X className="h-4 w-4" />Cancelar importação</Button>
              <Confirm title="Deseja prosseguir com a importação?" desc={`${parsed.rows.length} registros serão importados ou atualizados.`} onOk={run} okLabel="Prosseguir">
                <Button disabled={busy || parsed.rows.length === 0}>{busy ? "Importando…" : "Importar"}</Button>
              </Confirm>
            </div>
          </div>
          <div className="max-h-[480px] overflow-auto">
            <table className="data-table">
              <thead><tr>{COLUMNS.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {parsed.rows.slice(0, 100).map((r, i) => (
                  <tr key={i}>
                    <td>{fmtDate(r.data_geracao)}</td><td>{r.numero_pedido}</td><td>{r.status_origem}</td><td>{r.fornecedor}</td><td>{r.comprador}</td><td>{r.nome_no_pedido}</td><td>{r.fab}</td><td>{r.pro}</td><td>{r.pec}</td><td>{r.produto}</td><td className="max-w-[240px] truncate">{r.descricao}</td><td>{r.cod_fabricante}</td><td className="num">{fmtNum(r.qtd_solicitada)}</td><td className="num">{fmtNum(r.qtd_recebida)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {parsed.rows.length > 100 && <p className="p-3 text-xs text-muted-foreground">Mostrando 100 de {parsed.rows.length} registros.</p>}
          {parsed.errors.length > 0 && <ul className="border-t border-border p-4 text-xs text-destructive">{parsed.errors.slice(0, 20).map((e, i) => <li key={i}>Linha {e.linha}: {e.erro}</li>)}</ul>}
        </section>
      )}

      <ImportHistory />
    </div>
  );
}
