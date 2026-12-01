import { describe, expect, it } from "vitest";
import { estaPago, pagoPorPadrao, resumir, type Lancamento } from "../src/lancamentos";
import { lancamentoDoFixo, saldoAcumulado, type Recorrente } from "../src/fixos";
import { repositorioDemo } from "../src/repositorio";

const l = (id: string, data: string, valor: number, tipo: Lancamento["tipo"], pago?: boolean, extra: Partial<Lancamento> = {}): Lancamento =>
  ({ id, data, descricao: id, categoria: "Outros", valor, tipo, meio: "dinheiro", pago, ...extra });

describe("pago ou a pagar", () => {
  const lista = [
    l("salario", "2026-12-05", 300000, "entrada"),
    l("mercado", "2026-12-02", 40000, "saida", true),
    l("aluguel", "2026-12-10", 120000, "saida", false),
    l("antigo", "2026-12-03", 5000, "saida"), // lançado antes: conta como pago
    l("fatura", "2026-12-10", 20000, "saida", false, { pagamento: "credito", cartaoId: "c1" }),
  ];

  it("só desconta o que foi pago; o resto fica em a pagar", () => {
    const r = resumir(lista, "2026-12");
    expect(r.entrou).toBe(300000);
    expect(r.saiu).toBe(45000);
    expect(r.aPagar).toBe(140000);
    expect(r.sobra).toBe(255000);
    expect(r.noCredito).toBe(0);
  });

  it("depois de pagar a fatura, ela entra no que saiu", () => {
    const r = resumir(lista.map((x) => (x.id === "fatura" ? { ...x, pago: true } : x)), "2026-12");
    expect(r.saiu).toBe(65000);
    expect(r.noCredito).toBe(20000);
    expect(r.aPagar).toBe(120000);
  });

  it("saldo acumulado ignora o que está a pagar", () => {
    expect(saldoAcumulado(lista, { mes: "2026-12", valor: 1000 }, "2026-12")).toBe(1000 + 300000 - 45000);
  });

  it("entrada conta sempre", () => {
    expect(estaPago(l("x", "2026-12-01", 1, "entrada", false))).toBe(true);
  });

  it("padrão: hoje ou antes já pago, data futura e crédito a pagar", () => {
    expect(pagoPorPadrao("saida", false, "2026-12-01", "2026-12-01")).toBe(true);
    expect(pagoPorPadrao("saida", false, "2026-12-20", "2026-12-01")).toBe(false);
    expect(pagoPorPadrao("saida", true, "2026-11-20", "2026-12-01")).toBe(false);
    expect(pagoPorPadrao("entrada", false, "2026-12-20", "2026-12-01")).toBe(true);
  });

  it("fixo com dia que ainda não chegou entra a pagar", () => {
    const f: Recorrente = { id: "f", descricao: "Aluguel", categoria: "Casa", valor: 100, tipo: "saida", meio: "dinheiro", pagamento: null, cartaoId: null, dia: 20, desde: "2026-01", ativo: true };
    expect(lancamentoDoFixo(f, "2026-12", undefined, 100, "2026-12-01").pago).toBe(false);
    expect(lancamentoDoFixo(f, "2026-12", undefined, 100, "2026-12-25").pago).toBe(true);
  });

  it("marcar como pago no repositório", async () => {
    const repo = repositorioDemo([l("aluguel", "2026-12-10", 120000, "saida", false)]);
    await repo.marcarPago(["aluguel"], true);
    expect((await repo.listar("2026-12"))[0].pago).toBe(true);
  });
});
