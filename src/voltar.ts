// Botão Voltar do celular: fecha a folha ou a tela de detalhe aberta, em vez de sair do app.
import { useEffect, useRef } from "react";

const pilha: { fechar: () => void }[] = [];
const marcar = () => {
  if (!(history.state as { entreNos?: boolean } | null)?.entreNos) history.pushState({ entreNos: true }, "");
};
if (typeof window !== "undefined")
  window.addEventListener("popstate", () => {
    const topo = pilha[pilha.length - 1];
    if (!topo) return;
    // A folha pode pedir confirmação em vez de fechar: a marca volta para o próximo toque.
    marcar();
    topo.fechar();
  });

export function useVoltar(fechar: () => void, ativo = true) {
  const atual = useRef(fechar);
  atual.current = fechar;
  useEffect(() => {
    if (!ativo) return;
    const item = { fechar: () => atual.current() };
    pilha.push(item);
    marcar();
    return () => { pilha.splice(pilha.indexOf(item), 1); };
  }, [ativo]);
}
