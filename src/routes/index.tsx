import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
  head: () => ({
    meta: [
      { title: "Pedidos Chagas — Gestão de compras" },
      { name: "description", content: "Acompanhe pedidos de compra pendentes e parcialmente recebidos." },
      { property: "og:title", content: "Pedidos Chagas — Gestão de compras" },
      { property: "og:description", content: "Acompanhe pedidos de compra pendentes e parcialmente recebidos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});
