import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/OrderBits";

export const Route = createFileRoute("/_app/pedidos")({
  head: () => ({
    meta: [
      { title: "Pedidos — Gestão de Pedidos" },
      { name: "description", content: "Pedidos da gestão de pedidos de compra." },
      { property: "og:title", content: "Pedidos — Gestão de Pedidos" },
      { property: "og:description", content: "Pedidos da gestão de pedidos de compra." },
    ],
  }),
  component: () => (
    <div>
      <PageHeader title="Pedidos" subtitle="Módulo em construção." />
    </div>
  ),
});
