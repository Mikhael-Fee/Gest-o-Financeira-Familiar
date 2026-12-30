// Dinheiro (ou VR/VA) que passa de uma pessoa para outra, ou da Casa para uma pessoa.
// Quem manda já registra a saída; a entrada só nasce quando quem recebe toca em "Recebi".
// Da pessoa para a Casa continua sendo a ajuda da Casa (repositorioCasa).
import { supabase } from "./supabase";
import type { Meio } from "./lancamentos";
import type { Repositorio } from "./repositorio";
import type { RepositorioCasa } from "./repositorioCasa";
import type { Perfil } from "./tipos";

export type Transferencia = {
  id: string;
  data: string;
  de: string | null; // null = dinheiro da Casa
  para: string;
  criadoPor: string;
  valor: number;
  meio: Meio;
  descricao: string | null;
  status: "enviado" | "recebido";
};
export type NovaTransferencia = { para: string; valor: number; meio: Meio; data: string; descricao: string | null; daCasa: boolean };

export interface RepositorioTransferencias {
  /** null = o banco ainda não tem essa parte (migration 0011); o app esconde a opção. */
  listar(): Promise<Transferencia[] | null>;
  enviar(t: NovaTransferencia): Promise<void>;
  receber(id: string, data: string): Promise<void>;
  cancelar(id: string): Promise<void>;
}

/** Tabela que ainda não existe no banco. */
export const ehTabelaAusente = (codigo?: string) => codigo === "42P01" || codigo === "PGRST205";

export const repositorioTransferenciasSupabase: RepositorioTransferencias = {
  async listar() {
    const { data, error } = await supabase!.from("transferencias").select("id, data, de, para, criado_por, valor_centavos, meio, descricao, status").order("data", { ascending: false }).order("criado_em", { ascending: false }).limit(200);
    if (error && ehTabelaAusente(error.code)) return null;
    if (error) throw new Error("Não foi possível carregar as transferências.");
    return data.map((r) => ({ id: r.id, data: r.data, de: r.de, para: r.para, criadoPor: r.criado_por, valor: r.valor_centavos, meio: r.meio, descricao: r.descricao, status: r.status }));
  },
  async enviar(t) {
    const { error } = await supabase!.rpc("enviar_transferencia", { p_para: t.para, p_valor_centavos: t.valor, p_meio: t.meio, p_data: t.data, p_descricao: t.descricao, p_da_casa: t.daCasa });
    if (error) throw new Error("Não foi possível transferir. Confira a internet e tente de novo.");
  },
  async receber(id, data) {
    const { error } = await supabase!.rpc("receber_transferencia", { p_id: id, p_data: data });
    if (error) throw new Error("Não foi possível confirmar. Talvez a transferência tenha sido cancelada.");
  },
  async cancelar(id) {
    const { error } = await supabase!.rpc("cancelar_transferencia", { p_id: id });
    if (error) throw new Error("Não foi possível cancelar. Talvez a pessoa já tenha confirmado.");
  },
};

/** Na demonstração a lista é uma só para todos: dá para mandar como Mãe e confirmar como Filho. */
export function lojaTransferenciasDemo(inicial: Transferencia[]) {
  let lista = [...inicial];
  let seq = 0;
  const criou = new Map<string, () => Promise<void>>(); // como desfazer cada envio
  return (eu: string, pessoas: Perfil[], repo: Repositorio, casa: RepositorioCasa): RepositorioTransferencias => {
    const nome = (id: string | null) => pessoas.find((p) => p.id === id)?.nome ?? "Casa";
    return {
      async listar() {
        return lista.filter((t) => t.de === eu || t.para === eu || t.criadoPor === eu || t.de === null).sort((a, b) => b.data.localeCompare(a.data));
      },
      async enviar(t) {
        const id = `transf-${++seq}`;
        const descricao = `${t.descricao ?? "Transferência"} (para ${nome(t.para)})`;
        if (t.daCasa) {
          await casa.salvarDespesa({ data: t.data, descricao, valor: t.valor, meio: t.meio, paga: true });
          const d = (await casa.carregar(t.data.slice(0, 7))).despesas.filter((x) => x.descricao === descricao && x.valor === t.valor).pop()!;
          criou.set(id, () => casa.apagarDespesa(d.id));
        } else {
          await repo.salvar({ data: t.data, descricao, categoria: "Transferência", valor: t.valor, tipo: "saida", meio: t.meio });
          const l = (await repo.listar(t.data.slice(0, 7))).filter((x) => x.descricao === descricao && x.valor === t.valor).pop()!;
          criou.set(id, () => repo.apagar(l.id));
        }
        lista.push({ id, data: t.data, de: t.daCasa ? null : eu, para: t.para, criadoPor: eu, valor: t.valor, meio: t.meio, descricao: t.descricao, status: "enviado" });
      },
      async receber(id, data) {
        const t = lista.find((x) => x.id === id && x.para === eu && x.status === "enviado");
        if (!t) throw new Error("Transferência não encontrada.");
        await repo.salvar({ data, descricao: `${t.descricao ?? "Transferência"} (de ${nome(t.de)})`, categoria: "Transferência", valor: t.valor, tipo: "entrada", meio: t.meio });
        lista = lista.map((x) => (x.id === id ? { ...x, status: "recebido" } : x));
      },
      async cancelar(id) {
        const desfazer = criou.get(id);
        await (desfazer ? desfazer() : repo.apagar(`${id}-saida`)); // a de exemplo já vem com a saída
        lista = lista.filter((x) => x.id !== id);
      },
    };
  };
}
