// O que falta pagar e o que falta receber, numa lista só (tela Início).
import { estaPago, mesDe, type Lancamento, type Meio } from "./lancamentos";
import { valorSugerido, type HistoricoFixos, type Recorrente } from "./fixos";

export type APagar = {
  chave: string;
  tipo: "conta" | "fatura" | "divida" | "fixo";
  data: string;
  total: number;
  meio: Meio;
  itens: Lancamento[];
  cartaoId?: string;
  pessoa?: string;
  fixo?: Recorrente;
};
type Divida = Lancamento & { dono: string };
const soma = (ls: { valor: number }[]) => ls.reduce((s, l) => s + l.valor, 0);

/**
 * Tudo que vence até o mês escolhido e ainda não foi pago, do mais antigo para o mais novo.
 * Compras no crédito viram uma linha por fatura; dívidas com alguém da família, uma por pessoa.
 * Fixos ainda não lançados vêm no fim, como previsão, e não entram no total.
 */
export function listarAPagar(lancamentos: Lancamento[], devo: Divida[], fixos: Recorrente[], historico: HistoricoFixos, mes: string): APagar[] {
  const m = new Map<string, APagar>();
  const juntar = (chave: string, novo: Omit<APagar, "chave" | "itens" | "total">, l: Lancamento) => {
    const g = m.get(chave) ?? { ...novo, chave, itens: [], total: 0 };
    g.itens.push(l);
    g.total += l.valor;
    if (l.data < g.data) g.data = l.data;
    m.set(chave, g);
  };
  for (const l of lancamentos) {
    if (estaPago(l) || mesDe(l.data) > mes) continue;
    // Fatura é por cartão e mês: mudar o dia de vencimento no meio não parte a fatura em duas.
    if (l.pagamento === "credito" && l.cartaoId) juntar(`f-${l.cartaoId}-${mesDe(l.data)}`, { tipo: "fatura", data: l.data, meio: l.meio, cartaoId: l.cartaoId }, l);
    else juntar(l.id, { tipo: "conta", data: l.data, meio: l.meio }, l);
  }
  for (const l of devo) if (!l.pagamentoInformadoEm && mesDe(l.data) <= mes) juntar(`d-${l.dono}`, { tipo: "divida", data: l.data, meio: "dinheiro", pessoa: l.dono }, l);
  const previstos = fixos.filter((f) => f.tipo === "saida").map((f): APagar => ({
    chave: `x-${f.id}`, tipo: "fixo", data: `${mes}-${String(f.dia).padStart(2, "0")}`, total: valorSugerido(f, historico, mes).valor, meio: f.meio, itens: [], fixo: f,
  }));
  return [...[...m.values()].sort((a, b) => a.data.localeCompare(b.data)), ...previstos];
}

/** Total em dinheiro da lista (VR/VA e previsões ficam de fora). */
export const totalAPagar = (lista: APagar[]) => lista.filter((g) => g.meio === "dinheiro" && g.tipo !== "fixo").reduce((s, g) => s + g.total, 0);

export type AReceber = { pessoa: string; itens: Lancamento[]; total: number; avisado: number; avisadoEm: string | null };
/** Quem comprou no seu cartão e ainda não pagou, até o mês escolhido. */
export function listarAReceber(aReceber: Lancamento[], mes: string): AReceber[] {
  const m = new Map<string, Lancamento[]>();
  for (const l of aReceber) if (l.deQuem && mesDe(l.data) <= mes) m.set(l.deQuem, [...(m.get(l.deQuem) ?? []), l]);
  return [...m.entries()].map(([pessoa, itens]) => {
    const avisou = itens.filter((l) => l.pagamentoInformadoEm);
    return { pessoa, itens, total: soma(itens), avisado: soma(avisou), avisadoEm: avisou.map((l) => l.pagamentoInformadoEm!).sort().pop() ?? null };
  });
}
