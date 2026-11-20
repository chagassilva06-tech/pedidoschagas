import * as XLSX from "xlsx";

export const COLUMNS = [
  "Data Geracao Pedido",
  "Numero Pedido De Compra",
  "Status",
  "Nome Fornecedor",
  "Nome Comprador",
  "Nome No Pedido",
  "Fab",
  "Pro",
  "Pec",
  "Produto",
  "Descricao",
  "Cod. Fabricante",
  "Quantidade Peca",
  "Quantidade Peca Recebida",
] as const;

export const LATE_DAYS = 30;

export type Order = {
  id: string;
  numero_pedido: string;
  data_geracao: string | null;
  status_origem: string | null;
  fornecedor: string | null;
  comprador: string | null;
  nome_no_pedido: string | null;
  fab: string | null;
  pro: string | null;
  pec: string | null;
  produto: string;
  descricao: string | null;
  cod_fabricante: string;
  qtd_solicitada: number;
  qtd_recebida: number;
  finalizado: boolean;
  finalizado_em: string | null;
  import_id: string | null;
  updated_at: string;
  created_at: string;
};

export type OrderStatus = "Pendente" | "Parcial" | "Concluído";

export const pendente = (sol: number, rec: number) => Math.max(0, Number(sol) - Number(rec));
export const percentRecebido = (sol: number, rec: number) =>
  Number(sol) > 0 ? Math.min(100, (Number(rec) / Number(sol)) * 100) : 0;

export function statusOf(o: Pick<Order, "qtd_solicitada" | "qtd_recebida" | "finalizado">): OrderStatus {
  if (o.finalizado) return "Concluído";
  if (Number(o.qtd_recebida) <= 0) return "Pendente";
  if (Number(o.qtd_recebida) >= Number(o.qtd_solicitada)) return "Concluído";
  return "Parcial";
}

export function ageDays(date: string | null, now = new Date()) {
  if (!date) return 0;
  const d = new Date(date + "T00:00:00");
  return Math.max(0, Math.floor((now.getTime() - d.getTime()) / 86400000));
}

export function ageBucket(days: number) {
  if (days <= 30) return "0–30";
  if (days <= 60) return "31–60";
  if (days <= 90) return "61–90";
  return "+90";
}

export type Light = "verde" | "amarelo" | "vermelho";
export function lightOf(o: Order, now = new Date()): Light {
  const s = statusOf(o);
  if (s === "Concluído") return "verde";
  if (s === "Pendente" || ageDays(o.data_geracao, now) > LATE_DAYS) return "vermelho";
  return "amarelo";
}

export const fmtNum = (n: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(n);
export const fmtPct = (n: number) => `${n.toFixed(1).replace(".", ",")}%`;
export const fmtDate = (d: string | null) => (d ? new Date(d.length === 10 ? d + "T00:00:00" : d).toLocaleDateString("pt-BR") : "—");
export const fmtDateTime = (d: string) => new Date(d).toLocaleString("pt-BR");

function toNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return 0;
  if (typeof v === "number") return v;
  const s = String(v).trim().replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function toDate(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number") {
    const p = XLSX.SSF.parse_date_code(v);
    if (!p) return null;
    return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
  }
  const s = String(v).trim();
  const br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (br) {
    const y = br[3]!.length === 2 ? "20" + br[3] : br[3];
    return `${y}-${br[2]!.padStart(2, "0")}-${br[1]!.padStart(2, "0")}`;
  }
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return iso ? iso[0] : null;
}

export type ParsedRow = {
  numero_pedido: string;
  data_geracao: string | null;
  status_origem: string | null;
  fornecedor: string | null;
  comprador: string | null;
  nome_no_pedido: string | null;
  fab: string | null;
  pro: string | null;
  pec: string | null;
  produto: string;
  descricao: string | null;
  cod_fabricante: string;
  qtd_solicitada: number;
  qtd_recebida: number;
};

export type ParseResult = { rows: ParsedRow[]; errors: { linha: number; erro: string }[]; totalLinhas: number; duplicadosUnificados: number; missingColumns: string[] };

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());

/** Converte as linhas da planilha, unificando duplicados (mesmo pedido+produto+cód. fabricante) somando quantidades. */
export function parseRows(raw: Record<string, unknown>[]): ParseResult {
  const errors: ParseResult["errors"] = [];
  const headers = raw.length ? Object.keys(raw[0]!).map((h) => h.trim()) : [];
  const missingColumns = raw.length ? COLUMNS.filter((c) => !headers.includes(c)) : [...COLUMNS];
  const map = new Map<string, ParsedRow>();
  let dup = 0;
  raw.forEach((r0, i) => {
    const r: Record<string, unknown> = {};
    for (const k of Object.keys(r0)) r[k.trim()] = r0[k];
    const linha = i + 2;
    const numero = str(r["Numero Pedido De Compra"]);
    if (!numero) {
      if (Object.values(r).some((v) => str(v))) errors.push({ linha, erro: "Número do pedido vazio" });
      return;
    }
    const sol = toNumber(r["Quantidade Peca"]);
    const rec = toNumber(r["Quantidade Peca Recebida"]);
    if (sol === null || rec === null) {
      errors.push({ linha, erro: "Quantidade inválida" });
      return;
    }
    const row: ParsedRow = {
      numero_pedido: numero,
      data_geracao: toDate(r["Data Geracao Pedido"]),
      status_origem: str(r["Status"]) || null,
      fornecedor: str(r["Nome Fornecedor"]) || null,
      comprador: str(r["Nome Comprador"]) || null,
      nome_no_pedido: str(r["Nome No Pedido"]) || null,
      fab: str(r["Fab"]) || null,
      pro: str(r["Pro"]) || null,
      pec: str(r["Pec"]) || null,
      produto: str(r["Produto"]),
      descricao: str(r["Descricao"]) || null,
      cod_fabricante: str(r["Cod. Fabricante"]),
      qtd_solicitada: sol,
      qtd_recebida: rec,
    };
    const key = `${row.numero_pedido}|${row.produto}|${row.cod_fabricante}`;
    const ex = map.get(key);
    if (ex) {
      dup++;
      ex.qtd_solicitada += row.qtd_solicitada;
      ex.qtd_recebida += row.qtd_recebida;
    } else map.set(key, row);
  });
  return { rows: [...map.values()], errors, totalLinhas: raw.length, duplicadosUnificados: dup, missingColumns };
}

export async function readWorkbook(file: File) {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { cellDates: true });
  const ws = wb.Sheets[wb.SheetNames[0]!]!;
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });
}

export function downloadTemplate() {
  const ws = XLSX.utils.aoa_to_sheet([[...COLUMNS], ["01/11/2026", "12345", "Aberto", "Fornecedor Exemplo", "Comprador Exemplo", "Nome", "FAB", "PRO", "PEC", "PRD001", "Descrição do produto", "CF-001", 30, 15]]);
  ws["!cols"] = COLUMNS.map(() => ({ wch: 22 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Pedidos");
  XLSX.writeFile(wb, "modelo_pedidos.xlsx");
}

export function exportOrders(orders: Order[], fileName: string) {
  const data = orders.map((o) => ({
    "Data Geracao Pedido": fmtDate(o.data_geracao),
    "Numero Pedido De Compra": o.numero_pedido,
    "Nome Fornecedor": o.fornecedor ?? "",
    "Nome Comprador": o.comprador ?? "",
    "Nome No Pedido": o.nome_no_pedido ?? "",
    Fab: o.fab ?? "",
    Pro: o.pro ?? "",
    Pec: o.pec ?? "",
    Produto: o.produto,
    Descricao: o.descricao ?? "",
    "Cod. Fabricante": o.cod_fabricante,
    "Quantidade Peca": Number(o.qtd_solicitada),
    "Quantidade Peca Recebida": Number(o.qtd_recebida),
    "Quantidade Pendente": pendente(o.qtd_solicitada, o.qtd_recebida),
    "% Recebido": Number(percentRecebido(o.qtd_solicitada, o.qtd_recebida).toFixed(1)),
    Status: statusOf(o),
    "Dias em aberto": ageDays(o.data_geracao),
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Relatório");
  XLSX.writeFile(wb, fileName);
}

/** Gera um PDF simples (HTML imprimível em janela própria) a partir de uma tabela. */
export function downloadPdf(title: string, headers: string[], rows: (string | number)[][]) {
  const esc = (v: string | number | null | undefined) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/><title>${esc(title)}</title>
<style>
  body{font:12px/1.5 system-ui,sans-serif;margin:24px;color:#111}
  h1{font-size:16px;margin:0 0 4px}
  p.meta{color:#555;margin:0 0 16px}
  table{border-collapse:collapse;width:100%}
  th,td{border:1px solid #ccc;padding:4px 8px;text-align:left;white-space:nowrap}
  th{background:#f3f3f3;font-size:11px;text-transform:uppercase;letter-spacing:.03em}
  @media print{body{margin:0}}
</style></head><body>
<h1>${esc(title)}</h1>
<p class="meta">Gerado em ${new Date().toLocaleString("pt-BR")} — Gestão de Pedidos</p>
<table><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>
<script>window.onload=()=>setTimeout(()=>window.print(),200)</script>
</body></html>`;
  const w = window.open("", "_blank", "width=1000,height=700");
  if (!w) return;
  w.document.write(html);
  w.document.close();
}

/** HTML para visualização em PDF com linhas destacadas (saldo restante de parciais). */
export function downloadPdfRows(title: string, headers: string[], rows: { cells: (string | number)[]; highlight?: boolean }[]) {
  const esc = (v: string | number | null | undefined) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/><title>${esc(title)}</title>
<style>
  body{font:12px/1.5 system-ui,sans-serif;margin:24px;color:#111}
  h1{font-size:16px;margin:0 0 4px}
  p.meta{color:#555;margin:0 0 16px}
  table{border-collapse:collapse;width:100%}
  th,td{border:1px solid #ccc;padding:4px 8px;text-align:left;white-space:nowrap}
  th{background:#f3f3f3;font-size:11px;text-transform:uppercase;letter-spacing:.03em}
  tr.hl td{background:#fff8e1;font-weight:600}
  @media print{body{margin:0}}
</style></head><body>
<h1>${esc(title)}</h1>
<p class="meta">Gerado em ${new Date().toLocaleString("pt-BR")} — Gestão de Pedidos</p>
<table><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
<tbody>${rows.map((r) => `<tr class="${r.highlight ? "hl" : ""}">${r.cells.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>
<script>window.onload=()=>setTimeout(()=>window.print(),200)</script>
</body></html>`;
  const w = window.open("", "_blank", "width=1000,height=700");
  if (!w) return;
  w.document.write(html);
  w.document.close();
}

export function exportGrouped(rows: Record<string, string | number>[], fileName: string) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Relatório");
  XLSX.writeFile(wb, fileName);
}

export function groupBy(orders: Order[], key: "fornecedor" | "comprador") {
  const m = new Map<string, { nome: string; pedidos: Set<string>; sol: number; rec: number }>();
  for (const o of orders) {
    const k = o[key] || "(sem nome)";
    const g = m.get(k) ?? { nome: k, pedidos: new Set(), sol: 0, rec: 0 };
    g.pedidos.add(o.numero_pedido);
    g.sol += Number(o.qtd_solicitada);
    g.rec += Number(o.qtd_recebida);
    m.set(k, g);
  }
  return [...m.values()]
    .map((g) => ({ nome: g.nome, pedidos: g.pedidos.size, sol: g.sol, rec: g.rec, pend: pendente(g.sol, g.rec), pct: percentRecebido(g.sol, g.rec) }))
    .sort((a, b) => b.pend - a.pend);
}
