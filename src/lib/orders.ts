import * as XLSX from "xlsx";

export const COLUMNS = [
  "DATA GERACAO PEDIDO", "NUMERO PEDIDO DE COMPRA", "STATUS", "NOME FORNECEDOR",
  "NOME COMPRADOR", "NOME NO PEDIDO", "FAB", "PRO", "PEC", "PRODUTO", "DESCRICAO",
  "COD. FABRICANTE", "QUANTIDADE PECA", "QUANTIDADE PECA RECEBIDA",
] as const;

export const normalizeHeader = (value: unknown) => String(value ?? "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").toUpperCase();
export const MAX_WORKBOOK_BYTES = 5 * 1024 * 1024;
export const MAX_WORKBOOK_ROWS = 50000;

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
  if (percentRecebido(o.qtd_solicitada, o.qtd_recebida) === 100) return "Concluído";
  return "Parcial";
}

/** Count a purchase order once; every item must be complete for the order to be complete. */
export function orderTotals(orders: Pick<Order, "numero_pedido" | "qtd_solicitada" | "qtd_recebida" | "finalizado">[]) {
  const grouped = new Map<string, boolean>();
  for (const order of orders) grouped.set(order.numero_pedido, (grouped.get(order.numero_pedido) ?? true) && statusOf(order) === "Concluído");
  const concluded = [...grouped.values()].filter(Boolean).length;
  return { total: grouped.size, open: grouped.size - concluded, concluded };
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
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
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
    const [, day, month, year] = br;
    if (!day || !month || !year) return null;
    const y = year.length === 2 ? "20" + year : year;
    return `${y}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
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
  const first = raw[0];
  const headers = first ? Object.keys(first).map(normalizeHeader) : [];
  const missingColumns = raw.length ? COLUMNS.filter((c) => !headers.includes(c)) : [...COLUMNS];
  const map = new Map<string, ParsedRow>();
  let dup = 0;
  raw.forEach((r0, i) => {
    const r: Record<string, unknown> = {};
    for (const k of Object.keys(r0)) r[normalizeHeader(k)] = r0[k];
    const linha = i + 2;
    const numero = str(r["NUMERO PEDIDO DE COMPRA"]);
    if (!numero) {
      if (Object.values(r).some((v) => str(v))) errors.push({ linha, erro: "Número do pedido vazio" });
      return;
    }
    const sol = toNumber(r["QUANTIDADE PECA"]);
    const rec = toNumber(r["QUANTIDADE PECA RECEBIDA"]);
    if (sol === null || rec === null || sol < 0 || rec < 0) {
      errors.push({ linha, erro: "Quantidade inválida" });
      return;
    }
    const row: ParsedRow = {
      numero_pedido: numero,
      data_geracao: toDate(r["DATA GERACAO PEDIDO"]),
      status_origem: str(r["STATUS"]) || null,
      fornecedor: str(r["NOME FORNECEDOR"]) || null,
      comprador: str(r["NOME COMPRADOR"]) || null,
      nome_no_pedido: str(r["NOME NO PEDIDO"]) || null,
      fab: str(r["FAB"]) || null,
      pro: str(r["PRO"]) || null,
      pec: str(r["PEC"]) || null,
      produto: str(r["PRODUTO"]),
      descricao: str(r["DESCRICAO"]) || null,
      cod_fabricante: str(r["COD. FABRICANTE"]),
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

export function workbookSheet(buffer: ArrayBuffer) {
  if (buffer.byteLength > MAX_WORKBOOK_BYTES) throw new Error("Arquivo muito grande. O limite é 5 MB.");
  const wb = XLSX.read(buffer, { cellDates: true, cellStyles: true });
  const name = wb.SheetNames[0];
  const ws = name ? wb.Sheets[name] : undefined;
  if (!ws || !ws["!ref"]) throw new Error("A primeira aba está vazia.");
  const range = XLSX.utils.decode_range(ws["!ref"]);
  if (range.e.r - range.s.r > MAX_WORKBOOK_ROWS || range.e.c > 200) throw new Error("A planilha excede o limite de 50.000 linhas ou 201 colunas.");
  const headers = Array.from({ length: range.e.c - range.s.c + 1 }, (_, i) => normalizeHeader(ws[XLSX.utils.encode_cell({ r: range.s.r, c: range.s.c + i })]?.v));
  const present = headers.filter(Boolean);
  if (new Set(present).size !== present.length) throw new Error("Há títulos de colunas repetidos na planilha.");
  const missing = COLUMNS.filter((c) => !headers.includes(c));
  if (missing.length) throw new Error(`Colunas não encontradas: ${missing.join(", ")}`);
  return { wb, ws, range, headers };
}

export function parseWorkbook(buffer: ArrayBuffer) {
  const { ws, range, headers } = workbookSheet(buffer);
  const rows: Record<string, unknown>[] = [];
  for (let r = range.s.r + 1; r <= range.e.r; r++) {
    const row: Record<string, unknown> = {};
    headers.forEach((header, i) => {
      if (!header) return;
      const cell = ws[XLSX.utils.encode_cell({ r, c: range.s.c + i })];
      const numeric = header === "DATA GERACAO PEDIDO" || header === "QUANTIDADE PECA" || header === "QUANTIDADE PECA RECEBIDA";
      row[header] = (numeric ? cell?.v : cell?.w ?? cell?.v) ?? "";
    });
    rows.push(row);
  }
  return rows;
}

export async function readWorkbook(file: File) {
  return parseWorkbook(await file.arrayBuffer());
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
    "DATA GERACAO PEDIDO": fmtDate(o.data_geracao),
    "NUMERO PEDIDO DE COMPRA": o.numero_pedido,
    "NOME FORNECEDOR": o.fornecedor ?? "",
    "NOME COMPRADOR": o.comprador ?? "",
    "NOME NO PEDIDO": o.nome_no_pedido ?? "",
    "FAB": o.fab ?? "",
    "PRO": o.pro ?? "",
    "PEC": o.pec ?? "",
    "PRODUTO": o.produto,
    "DESCRICAO": o.descricao ?? "",
    "COD. FABRICANTE": o.cod_fabricante,
    "QUANTIDADE PECA": Number(o.qtd_solicitada),
    "QUANTIDADE PECA RECEBIDA": Number(o.qtd_recebida),
    "QUANTIDADE PENDENTE": pendente(o.qtd_solicitada, o.qtd_recebida),
    "% RECEBIDO": Number(percentRecebido(o.qtd_solicitada, o.qtd_recebida).toFixed(1)),
    "STATUS": statusOf(o),
    "DIAS EM ABERTO": ageDays(o.data_geracao),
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
<p class="meta">Gerado em ${new Date().toLocaleString("pt-BR")} — Pedidos Chagas</p>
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
<p class="meta">Gerado em ${new Date().toLocaleString("pt-BR")} — Pedidos Chagas</p>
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
