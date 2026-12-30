import { describe, expect, it } from "vitest";
import { listarAPagar, listarAReceber, totalAPagar } from "../src/pendencias";
import type { Lancamento } from "../src/lancamentos";
import type { Recorrente } from "../src/fixos";

const l = (id: string, data: string, extra: Partial<Lancamento> = {}): Lancamento =>
  ({ id, data, descricao: id, categoria: "Compras", valor: 1000, tipo: "saida", meio: "dinheiro", pago: false, ...extra });
const fixo: Recorrente = { id: "s", descricao: "Streaming", categoria: "Lazer", valor: 5590, tipo: "saida", meio: "dinheiro", pagamento: null, cartaoId: null, dia: 15, desde: "2026-01", ativo: true };

describe("a pagar", () => {
  const credito = { pagamento: "credito" as const, cartaoId: "nu" };
  const lista = listarAPagar(
    [l("luz", "2026-12-20"), l("a", "2026-12-10", credito), l("b", "2026-12-12", credito), l("velha", "2026-11-05"), l("futura", "2027-01-05"), l("feita", "2026-12-01", { pago: true }), l("vr", "2026-12-21", { meio: "beneficio" })],
    [{ ...l("d1", "2026-12-15"), dono: "mae" }, { ...l("d2", "2026-11-15"), dono: "mae" }, { ...l("d3", "2026-12-15", { pagamentoInformadoEm: "2026-12-16" }), dono: "mae" }],
    [fixo], new Map() as never, "2026-12",
  );
  it("junta a fatura por cartão e a dívida por pessoa, da mais antiga para a mais nova", () => {
    expect(lista.map((g) => [g.tipo, g.total, g.data])).toEqual([
      ["conta", 1000, "2026-11-05"], ["divida", 2000, "2026-11-15"], ["fatura", 2000, "2026-12-10"], ["conta", 1000, "2026-12-20"], ["conta", 1000, "2026-12-21"], ["fixo", 5590, "2026-12-15"],
    ]);
  });
  it("o total não soma VR/VA nem os fixos ainda não lançados", () => expect(totalAPagar(lista)).toBe(6000));
});

it("a receber: uma linha por pessoa, com o que ela já disse que pagou", () => {
  const r = listarAReceber([l("x", "2026-12-10", { deQuem: "mae" }), l("y", "2026-11-10", { deQuem: "mae", valor: 500, pagamentoInformadoEm: "2026-12-02" }), l("z", "2027-01-10", { deQuem: "mae" })], "2026-12");
  expect(r.map((x) => [x.pessoa, x.total, x.avisado, x.avisadoEm])).toEqual([["mae", 1500, 500, "2026-12-02"]]);
});
