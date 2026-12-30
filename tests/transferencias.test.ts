import { describe, expect, it } from "vitest";
import { ehTabelaAusente, lojaTransferenciasDemo } from "../src/transferencias";
import { repositorioDemo, todasAsPaginas, type NovoLancamento, type Repositorio } from "../src/repositorio";
import { repositorioCasaDemo } from "../src/repositorioCasa";
import { resumirCasa } from "../src/casa";
import { porMes } from "../src/busca";
import { PERFIS_DEMO } from "../src/demo";
import type { Lancamento } from "../src/lancamentos";

const [mae, , filho] = PERFIS_DEMO;
const MES = "2026-12";
const cenario = () => {
  const loja = lojaTransferenciasDemo([]);
  const casa = repositorioCasaDemo({ ajudas: [], despesas: [], combinados: [] });
  const rm: Repositorio = repositorioDemo([]);
  const rf: Repositorio = repositorioDemo([]);
  return { casa, rm, rf, tm: loja(mae.id, PERFIS_DEMO, rm, casa), tf: loja(filho.id, PERFIS_DEMO, rf, casa) };
};
const envio = { para: filho.id, valor: 5000, meio: "dinheiro" as const, data: "2026-12-10", descricao: null, daCasa: false };

describe("transferências", () => {
  it("sai na hora de quem manda e só entra depois do Recebi, uma vez", async () => {
    const { rm, rf, tm, tf } = cenario();
    await tm.enviar(envio);
    expect((await rm.listar(MES)).map((l) => [l.tipo, l.valor, l.categoria])).toEqual([["saida", 5000, "Transferência"]]);
    expect(await rf.listar(MES)).toEqual([]);
    const [t] = (await tf.listar())!;
    await tf.receber(t.id, "2026-12-11");
    expect((await rf.listar(MES)).map((l) => [l.tipo, l.valor])).toEqual([["entrada", 5000]]);
    await expect(tf.receber(t.id, "2026-12-11")).rejects.toThrow();
    expect(await rf.listar(MES)).toHaveLength(1);
  });
  it("cancelar antes do Recebi desfaz a saída", async () => {
    const { rm, tm } = cenario();
    await tm.enviar(envio);
    await tm.cancelar((await tm.listar())![0].id);
    expect(await rm.listar(MES)).toEqual([]);
    expect(await tm.listar()).toEqual([]);
  });
  it("da Casa: sai do dinheiro da Casa, não de quem mandou", async () => {
    const { rm, tm, casa } = cenario();
    await tm.enviar({ ...envio, daCasa: true });
    expect(await rm.listar(MES)).toEqual([]);
    expect(resumirCasa(await casa.carregar(MES), PERFIS_DEMO, MES)).toMatchObject({ caixaDinheiro: -5000, aPagar: 0 });
  });
  it("reconhece o banco sem a tabela nova", () => expect([ehTabelaAusente("PGRST205"), ehTabelaAusente("42P01"), ehTabelaAusente("42501"), ehTabelaAusente()]).toEqual([true, true, false, false]));
});

it("busca todas as páginas quando passa de 1000 linhas", async () => {
  const banco = Array.from({ length: 2300 }, (_, i) => i);
  const r = await todasAsPaginas<number>(async (de, ate) => ({ data: banco.slice(de, ate + 1), error: null }), "erro");
  expect(r).toEqual(banco);
  await expect(todasAsPaginas(async () => ({ data: null, error: {} }), "falhou")).rejects.toThrow("falhou");
});

it("a busca separa VR/VA do dinheiro", () => {
  const b: NovoLancamento = { data: "2026-12-01", descricao: "", categoria: "Alimentação", valor: 100, tipo: "saida", meio: "dinheiro" };
  const itens = [{ ...b, id: "1" }, { ...b, id: "2", meio: "beneficio", valor: 30 }, { ...b, id: "3", tipo: "entrada", meio: "beneficio", valor: 70 }] as Lancamento[];
  expect(porMes(itens)[0]).toMatchObject({ entrou: 0, saiu: 100, entrouVr: 70, saiuVr: 30 });
});

it("conta da Casa em VR/VA fica separada no que falta pagar", () => {
  const d = { data: "2026-12-05", descricao: "x", status: "a_pagar" as const, pagaPor: null };
  expect(resumirCasa({ ajudas: [], combinados: [], despesas: [{ ...d, id: "1", valor: 100, meio: "dinheiro" }, { ...d, id: "2", valor: 40, meio: "beneficio" }] }, PERFIS_DEMO, MES)).toMatchObject({ aPagar: 140, aPagarBeneficio: 40 });
});
