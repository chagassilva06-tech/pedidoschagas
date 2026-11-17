import { lightOf, statusOf, type Order } from "@/lib/orders";

const LIGHT = { verde: "bg-success", amarelo: "bg-warning", vermelho: "bg-destructive" } as const;

export function StatusCell({ o }: { o: Order }) {
  const l = lightOf(o);
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`h-2.5 w-2.5 rounded-full ${LIGHT[l]}`} aria-hidden />
      {statusOf(o)}
    </span>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function Kpi({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "primary" | "warning" | "destructive" }) {
  const c = tone === "primary" ? "text-primary" : tone === "warning" ? "text-warning" : tone === "destructive" ? "text-destructive" : "text-foreground";
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`kpi-value mt-2 ${c}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function uniq(orders: Order[], k: "fornecedor" | "comprador") {
  return [...new Set(orders.map((o) => o[k]).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b));
}
