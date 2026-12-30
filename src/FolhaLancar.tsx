import { useState } from "react";
import { hojeISO, mesDe } from "./lancamentos";
import type { NovoLancamento } from "./repositorio";
import { Acerto } from "./Acerto";
import { FormDespesa } from "./FormDespesa";
import { FormLancamento } from "./FormLancamento";
import { FormTransferir } from "./FormTransferir";
import { Segmento } from "./Folha";
import { useApp, type Lancar } from "./contexto";

type Modo = "saida" | "entrada" | "transferir" | "despesa";

/** Lançamento em branco no mês que está na tela. */
export const lancamentoNovo = (mes: string): NovoLancamento => ({ data: mes === mesDe(hojeISO()) ? hojeISO() : `${mes}-01`, descricao: "", categoria: "Alimentação", valor: 0, tipo: "saida", meio: "dinheiro" });

/** O botão "+": uma folha só, com o tipo no topo. */
export function FolhaLancar({ pedido, fechar }: { pedido: Lancar; fechar: () => void }) {
  const { gerencia, mes } = useApp();
  const [modo, setModo] = useState<Modo>(pedido.modo === "lancamento" ? pedido.inicial.tipo : pedido.modo === "despesa" ? "despesa" : "transferir");
  if (pedido.modo === "acerto") return <Acerto tipo={pedido.tipo} pessoa={pedido.pessoa} fechar={fechar} />;
  const opcoes: [Modo, string][] = [["saida", "Gastei"], ["entrada", "Recebi"], ["transferir", "Transferir"], ...(gerencia ? [["despesa", "Conta da Casa"] as [Modo, string]] : [])];
  const topo = pedido.solto ? undefined : <Segmento rotulo="O que você quer adicionar" valor={modo} mudar={setModo} opcoes={opcoes} />;
  if (modo === "transferir") return <FormTransferir inicial={pedido.modo === "transferir" ? pedido : { modo: "transferir" }} topo={topo} fechar={fechar} />;
  if (modo === "despesa") return <FormDespesa topo={topo} fechar={fechar} />;
  return <FormLancamento inicial={pedido.modo === "lancamento" ? pedido.inicial : lancamentoNovo(mes)} topo={topo} mudarTipo={topo ? modo : undefined} fechar={fechar} />;
}
