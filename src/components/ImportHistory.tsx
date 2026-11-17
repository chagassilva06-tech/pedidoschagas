import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { importsQuery } from "@/lib/data";
import { fmtDateTime } from "@/lib/orders";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

export function ImportHistory() {
  const qc = useQueryClient();
  const { data = [] } = useQuery(importsQuery);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["imports"] }); qc.invalidateQueries({ queryKey: ["orders"] }); };

  const del = async (id: string) => {
    const { error: e1 } = await supabase.from("orders").delete().eq("import_id", id);
    const { error: e2 } = await supabase.from("imports").delete().eq("id", id);
    if (e1 || e2) { toast.error((e1 || e2)!.message); return; }
    toast.success("Planilha excluída e dados removidos"); refresh();
  };
  const wipe = async () => {
    const { error } = await supabase.from("orders").delete().not("id", "is", null);
    if (error) { toast.error(error.message); return; }
    await supabase.from("imports").delete().not("id", "is", null);
    toast.success("Todos os dados foram zerados"); refresh();
  };

  return (
    <section className="rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border p-4">
        <h2 className="text-sm font-semibold">Histórico de importações</h2>
        <Confirm title="Zerar todos os dados?" desc="Todos os pedidos e o histórico de importações serão apagados. O dashboard ficará zerado." onOk={wipe}>
          <Button variant="outline" size="sm"><Trash2 className="h-4 w-4" />Zerar dados</Button>
        </Confirm>
      </div>
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>Data e hora</th><th>Arquivo</th><th>Usuário</th><th className="num">Linhas</th><th className="num">Importados</th><th className="num">Novos</th><th className="num">Atualizados</th><th>Erros</th><th /></tr></thead>
          <tbody>
            {data.map((i) => {
              const errs = (i.errors as { linha: number; erro: string }[]) ?? [];
              return (
                <tr key={i.id}>
                  <td>{fmtDateTime(i.created_at)}</td><td>{i.file_name}</td><td>{i.user_email}</td>
                  <td className="num">{i.total_rows}</td><td className="num">{i.imported}</td><td className="num">{i.created_count}</td><td className="num">{i.updated_count}</td>
                  <td>{errs.length ? <details><summary className="cursor-pointer text-destructive">{errs.length} erro(s)</summary><ul className="mt-1 text-xs text-muted-foreground">{errs.slice(0, 50).map((e, k) => <li key={k}>Linha {e.linha}: {e.erro}</li>)}</ul></details> : <span className="text-muted-foreground">—</span>}</td>
                  <td>
                    <Confirm title="Excluir esta planilha?" desc="Os pedidos atualizados por esta importação serão removidos do dashboard." onOk={() => del(i.id)}>
                      <Button variant="ghost" size="sm" aria-label="Excluir planilha"><Trash2 className="h-4 w-4" /></Button>
                    </Confirm>
                  </td>
                </tr>
              );
            })}
            {data.length === 0 && <tr><td colSpan={9} className="py-6 text-center text-muted-foreground">Nenhuma importação ainda.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function Confirm({ title, desc, onOk, children, okLabel = "Confirmar" }: { title: string; desc: string; onOk: () => void; children: React.ReactNode; okLabel?: string }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{desc}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={onOk}>{okLabel}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
