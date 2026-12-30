// O que todas as telas compartilham: quem sou, mês escolhido, cadastros e ações do app.
import { createContext, useContext } from "react";
import type { Cartao } from "./cartoes";
import type { NovoLancamento, Repositorio } from "./repositorio";
import type { RepositorioCasa } from "./repositorioCasa";
import type { RepositorioPrivacidade } from "./privacidade";
import type { RepositorioTransferencias, Transferencia } from "./transferencias";
import type { Perfil } from "./tipos";
import type { Meio } from "./lancamentos";

export type Aba = "inicio" | "casa" | "cartoes" | "resumo" | "menu" | "familia";
export type Detalhe = { tipo: "cartao"; id: string } | { tipo: "busca" } | null;
/** O que abrir na folha de lançar. `solto` = sem as opções do topo (Gastei, Recebi...). */
export type Lancar =
  | { modo: "lancamento"; inicial: NovoLancamento; solto?: boolean }
  | { modo: "transferir"; para?: string; meio?: Meio; valor?: number; forma?: "enviado" | "pago_direto"; solto?: boolean }
  | { modo: "despesa"; solto?: boolean }
  | { modo: "acerto"; tipo: "paguei" | "recebi"; pessoa: string };

export type Contexto = {
  repo: Repositorio;
  casa: RepositorioCasa;
  privacidade: RepositorioPrivacidade;
  perfil: Perfil;
  familia: Perfil[];
  demo: boolean;
  gerencia: boolean; // pais: cuidam da Casa
  nomeDe: (id?: string | null) => string;
  mes: string;
  setMes: (m: string) => void;
  /** Muda a cada gravação: as telas recarregam. */
  versao: number;
  mudou: () => void;
  avisar: (texto: string, desfazer?: () => Promise<void>) => void;
  cartoes: Cartao[];
  queUso: Cartao[];
  transf: RepositorioTransferencias;
  /** null = o banco ainda não tem transferências entre pessoas. */
  transferencias: Transferencia[] | null;
  ir: (a: Aba) => void;
  abrirDetalhe: (d: Detalhe) => void;
  lancar: (l: Lancar) => void;
  sair: () => void;
};

export const AppContexto = createContext<Contexto | null>(null);
export const useApp = () => useContext(AppContexto)!;
