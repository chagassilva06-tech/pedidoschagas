import { describe, it, expect } from "vitest";
import { pendente, percentRecebido, statusOf, parseRows, ageBucket } from "./orders";

describe("regras de cálculo", () => {
  it("30 solicitadas, 15 recebidas → 15 pendentes e 50%", () => {
    expect(pendente(30, 15)).toBe(15);
    expect(percentRecebido(30, 15)).toBe(50);
  });
  it("status", () => {
    expect(statusOf({ qtd_solicitada: 30, qtd_recebida: 0, finalizado: false })).toBe("Pendente");
    expect(statusOf({ qtd_solicitada: 30, qtd_recebida: 15, finalizado: false })).toBe("Parcial");
    expect(statusOf({ qtd_solicitada: 30, qtd_recebida: 15, finalizado: true })).toBe("Concluído");
  });
  it("faixas de dias", () => {
    expect(ageBucket(30)).toBe("0–30");
    expect(ageBucket(31)).toBe("31–60");
    expect(ageBucket(91)).toBe("+90");
  });
  it("duplicados são unificados somando quantidades", () => {
    const base = { "Numero Pedido De Compra": "1", Produto: "P", "Cod. Fabricante": "C" };
    const r = parseRows([
      { ...base, "Quantidade Peca": 10, "Quantidade Peca Recebida": 2 },
      { ...base, "Quantidade Peca": 5, "Quantidade Peca Recebida": 3 },
    ]);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]!.qtd_solicitada).toBe(15);
    expect(r.rows[0]!.qtd_recebida).toBe(5);
  });
});
