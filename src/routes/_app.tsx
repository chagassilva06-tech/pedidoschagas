import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutDashboard, Upload, ClipboardList, FileBarChart, Settings, LogOut, Menu, PackageCheck, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { settingsQuery } from "@/lib/data";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app")({ component: AppLayout });

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/importar", label: "Importação", icon: Upload },
  { to: "/pedidos", label: "Pedidos", icon: ClipboardList },
  { to: "/relatorios", label: "Relatórios", icon: FileBarChart },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
] as const;

function AppLayout() {
  const { user, isAdmin, loading } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) nav({ to: "/login" });
  }, [loading, user, nav]);

  if (loading || !user) return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Carregando…</div>;

  if (!isAdmin)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-xl font-semibold">Acesso aguardando liberação</h1>
        <p className="max-w-sm text-sm text-muted-foreground">Sua conta ({user.email}) ainda não tem permissão. Peça ao administrador para liberar seu acesso.</p>
        <Button variant="outline" onClick={() => supabase.auth.signOut()}>Sair</Button>
      </div>
    );

  return (
    <div className="flex min-h-screen bg-background">
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform md:static md:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between p-4">
          <Logo />
          <button className="md:hidden" onClick={() => setOpen(false)} aria-label="Fechar menu"><X className="h-5 w-5" /></button>
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              activeProps={{ className: "bg-sidebar-accent !text-sidebar-primary font-medium" }}>
              <n.icon className="h-4 w-4" />{n.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <p className="truncate px-3 pb-2 text-xs text-muted-foreground">{user.email}</p>
          <button onClick={() => supabase.auth.signOut()} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent"><LogOut className="h-4 w-4" />Sair</button>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-background/70 md:hidden" onClick={() => setOpen(false)} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-border p-3 md:hidden">
          <button onClick={() => setOpen(true)} aria-label="Abrir menu"><Menu className="h-5 w-5" /></button>
          <span className="font-semibold">Gestão de Pedidos</span>
        </header>
        <main className="flex-1 p-4 md:p-8"><Outlet /></main>
        <footer className="border-t border-border px-4 py-4 text-center text-xs text-muted-foreground">Desenvolvido por Francisco Chagas</footer>
      </div>
    </div>
  );
}

function Logo() {
  const qc = useQueryClient();
  const { data } = useQuery(settingsQuery);
  const ref = useRef<HTMLInputElement>(null);
  const onFile = (f?: File) => {
    if (!f) return;
    if (f.size > 500_000) { toast.error("Imagem muito grande (máx. 500 KB)."); return; }
    const r = new FileReader();
    r.onload = async () => {
      const { error } = await supabase.from("app_settings").update({ logo_data: String(r.result), updated_at: new Date().toISOString() }).eq("id", 1);
      if (error) toast.error(error.message);
      else { toast.success("Logotipo atualizado"); qc.invalidateQueries({ queryKey: ["settings"] }); }
    };
    r.readAsDataURL(f);
  };
  return (
    <button onClick={() => ref.current?.click()} title="Clique para alterar o logotipo" className="flex items-center gap-2 text-left">
      {data?.logo_data ? (
        <img src={data.logo_data} alt="Logotipo" className="h-10 max-w-[150px] object-contain" />
      ) : (
        <>
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground"><PackageCheck className="h-5 w-5" /></div>
          <span className="text-sm font-semibold leading-tight">Gestão de<br />Pedidos</span>
        </>
      )}
      <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
    </button>
  );
}
