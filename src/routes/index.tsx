import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
  head: () => ({
    meta: [
      { title: "Gestão de Pedidos" },
      { name: "description", content: "Acompanhe pedidos de compra pendentes e parcialmente recebidos." },
      { property: "og:title", content: "Gestão de Pedidos" },
      { property: "og:description", content: "Acompanhe pedidos de compra pendentes e parcialmente recebidos." },
    ],
  }),
});
