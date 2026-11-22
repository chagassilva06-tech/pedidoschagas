import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LayoutDashboard, Upload, ClipboardList, FileBarChart, Settings, LogOut, Menu, Boxes, X } from "lucide-react";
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
      <aside id="app-sidebar" className={`fixed inset-y-0 left-0 z-40 flex w-52 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between px-4 py-6">
          <Logo />
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setOpen(false)} aria-label="Fechar menu"><X className="h-5 w-5" /></Button>
        </div>
        <nav aria-label="Menu principal" className="flex-1 space-y-1 px-3 pt-3">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-md border border-transparent px-3 py-2.5 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              activeProps={{ className: "nav-raised border-sidebar-primary/15 bg-sidebar-accent !text-sidebar-primary font-medium" }}>
              <n.icon className="h-4 w-4" />{n.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <p className="truncate px-3 pb-2 text-xs text-muted-foreground">{user.email}</p>
          <Button variant="ghost" onClick={() => supabase.auth.signOut()} className="w-full justify-start gap-3 px-3 text-sidebar-foreground/80"><LogOut className="h-4 w-4" />Sair</Button>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-background/70 md:hidden" onClick={() => setOpen(false)} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-border p-3 md:hidden">
          <Button variant="ghost" size="icon" onClick={() => setOpen(true)} aria-label="Abrir menu" aria-expanded={open} aria-controls="app-sidebar"><Menu className="h-5 w-5" /></Button>
          <span className="font-semibold">Pedidos Chagas</span>
        </header>
        <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 md:p-6 lg:px-8"><Outlet /></main>
        <footer className="border-t border-border/60 px-4 py-3 text-center text-[11px] text-muted-foreground">Desenvolvido por Francisco Chagas</footer>
      </div>
    </div>
  );
}

function Logo() {
  const { data } = useQuery(settingsQuery);
  return (
    <div className="flex items-center gap-2 text-left">
      {data?.logo_data ? (
        <img src={data.logo_data} alt="Logotipo" className="h-10 max-w-[150px] object-contain" />
      ) : (
        <>
          <div className="nav-raised flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-primary/20 bg-accent text-primary"><Boxes className="h-5 w-5" /></div>
          <span className="text-sm font-semibold leading-tight">Pedidos<br />Chagas</span>
        </>
      )}
    </div>
  );
}
