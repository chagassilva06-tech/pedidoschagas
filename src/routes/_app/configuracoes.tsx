import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/OrderBits";

export const Route = createFileRoute("/_app/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações — Gestão de Pedidos" },
      { name: "description", content: "Configurações da gestão de pedidos de compra." },
      { property: "og:title", content: "Configurações — Gestão de Pedidos" },
      { property: "og:description", content: "Configurações da gestão de pedidos de compra." },
    ],
  }),
  component: () => (
    <div>
      <PageHeader title="Configurações" subtitle="Módulo em construção." />
    </div>
  ),
});
