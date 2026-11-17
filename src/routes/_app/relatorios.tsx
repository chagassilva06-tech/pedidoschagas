import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/OrderBits";

export const Route = createFileRoute("/_app/relatorios")({
  head: () => ({
    meta: [
      { title: "Relatórios — Gestão de Pedidos" },
      { name: "description", content: "Relatórios da gestão de pedidos de compra." },
      { property: "og:title", content: "Relatórios — Gestão de Pedidos" },
      { property: "og:description", content: "Relatórios da gestão de pedidos de compra." },
    ],
  }),
  component: () => (
    <div>
      <PageHeader title="Relatórios" subtitle="Módulo em construção." />
    </div>
  ),
});
