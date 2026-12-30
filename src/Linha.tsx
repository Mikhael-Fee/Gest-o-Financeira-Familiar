// Linhas de lista usadas em várias telas.
import type { ReactNode } from "react";
import { reais } from "./dinheiro";
import { useApp } from "./contexto";
import { IconeCategoria } from "./icones";
import { estaPago, type Lancamento } from "./lancamentos";
import { dataCurta } from "./texto";

/** Ícone, nome, detalhe, valor e (se houver) um botão de ação. */
export function Linha({ icone, titulo, detalhe, alerta, valor, tom, abrir, rotuloAbrir, acao }: {
  icone?: ReactNode; titulo: ReactNode; detalhe?: ReactNode; alerta?: boolean; valor?: ReactNode; tom?: "entrada" | "apagado"; abrir?: () => void; rotuloAbrir?: string; acao?: ReactNode;
}) {
  const miolo = (
    <>
      {icone}
      <span className="texto"><b>{titulo}</b>{detalhe && <span className={alerta ? "atrasada" : undefined}>{detalhe}</span>}</span>
      {valor !== undefined && !acao && <span className={`valor ${tom ?? ""}`}>{valor}</span>}
    </>
  );
  return (
    <li className={acao ? "com-acao" : undefined}>
      {abrir ? <button className="item" aria-label={rotuloAbrir} onClick={abrir}>{miolo}</button> : <div className="item">{miolo}</div>}
      {acao && <span className="fim">{valor !== undefined && <span className={`valor ${tom ?? ""}`}>{valor}</span>}{acao}</span>}
    </li>
  );
}

/** Um lançamento meu. Tocar abre para editar. */
export function LinhaLancamento({ l }: { l: Lancamento }) {
  const { cartoes, nomeDe, lancar } = useApp();
  const c = cartoes.find((x) => x.id === l.cartaoId);
  const extra = [
    l.pagamento ? `${c ? c.banco : "cartão"}${l.pagamento === "debito" ? " débito" : l.parcelas && l.parcelas > 1 ? ` ${l.parcela}/${l.parcelas}` : ""}` : l.meio === "beneficio" ? "VR/VA" : null,
    l.deQuem ? `de ${nomeDe(l.deQuem)}${l.reembolsoId ? " (já pagou)" : ""}` : null,
    estaPago(l) ? null : "a pagar",
  ].filter(Boolean);
  return (
    <Linha icone={<IconeCategoria l={l} />} titulo={l.descricao} detalhe={[dataCurta(l.data), ...extra].join(" · ")}
      valor={`${l.tipo === "entrada" ? "+" : "−"}${reais(l.valor)}`} tom={l.tipo === "entrada" ? "entrada" : estaPago(l) ? undefined : "apagado"}
      abrir={() => lancar({ modo: "lancamento", inicial: l, solto: true })} />
  );
}

export const Painel = ({ titulo, lado, children, classe = "" }: { titulo?: ReactNode; lado?: ReactNode; children: ReactNode; classe?: string }) => (
  <section className={`secao ${classe}`}>
    {titulo && <div className="cabeca"><h2>{titulo}</h2>{lado}</div>}
    <div className="painel">{children}</div>
  </section>
);
/** Seção que fica fechada até a pessoa abrir. */
export const Recolhido = ({ titulo, lado, children }: { titulo: string; lado?: ReactNode; children: ReactNode }) => (
  <details className="painel recolhido"><summary><h2>{titulo}</h2>{lado && <span className="nota">{lado}</span>}</summary>{children}</details>
);
