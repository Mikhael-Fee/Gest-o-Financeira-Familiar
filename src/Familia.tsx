import { useCallback, useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { reais } from "./dinheiro";
import { NIVEIS, type Nivel, type VisaoPessoa } from "./privacidade";
import { ROTULO_PAPEL } from "./tipos";
import { IconeCategoria, Inicial, Ladrilho } from "./icones";
import { Linha, Painel, Recolhido } from "./Linha";
import { useApp } from "./contexto";
import { dataCurta, msgErro, plural } from "./texto";

/** O que cada pessoa escolheu mostrar das próprias finanças. */
export function Familia() {
  const { privacidade: repo, perfil: eu, familia, mes, avisar } = useApp();
  const [meuNivel, setMeuNivel] = useState<Nivel | null>(null);
  const [visoes, setVisoes] = useState<Record<string, VisaoPessoa>>({});
  const [erro, setErro] = useState("");
  const outros = familia.filter((p) => p.id !== eu.id);

  const carregar = useCallback(async () => {
    try {
      const niveis = await repo.niveis();
      setMeuNivel(niveis[eu.id] ?? "nada");
      setVisoes(Object.fromEntries(await Promise.all(outros.map(async (p) => [p.id, await repo.ver(p.id, mes)] as const))));
      setErro("");
    } catch (e) {
      setErro(msgErro(e));
    }
  }, [repo, eu.id, mes, familia]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => void carregar(), [carregar]);

  async function escolher(n: Nivel) {
    const antes = meuNivel;
    setMeuNivel(n);
    try {
      await repo.salvarNivel(eu.id, n);
      avisar(n === "nada" ? "Suas finanças estão privadas" : "Escolha salva");
    } catch (e) {
      setMeuNivel(antes);
      setErro(msgErro(e));
    }
  }

  return (
    <>
      {erro && <p className="erro painel" role="alert">{erro}</p>}
      <Painel titulo="A família">
        <ul className="lista">
          {outros.map((p) => {
            const v = visoes[p.id];
            const r = v?.resumo;
            if (!v) return <Linha key={p.id} icone={<Inicial nome={p.nome} />} titulo={p.nome} detalhe="Carregando…" />;
            if (!r) return <Linha key={p.id} icone={<Ladrilho><Lock /></Ladrilho>} titulo={p.nome} detalhe={`${ROTULO_PAPEL[p.papel]}. Finanças privadas`} />;
            return <Linha key={p.id} icone={<Inicial nome={p.nome} />} titulo={p.nome} valor={reais(r.entrou - r.saiu)}
              detalhe={<>Entrou {reais(r.entrou)}, saiu {reais(r.saiu)}{(r.beneficioRecebido > 0 || r.beneficioGasto > 0) && <>. VR/VA: recebeu {reais(r.beneficioRecebido)}, usou {reais(r.beneficioGasto)}</>}</>} />;
          })}
        </ul>
      </Painel>
      {outros.map((p) => {
        const l = visoes[p.id]?.lancamentos;
        return l && (
          <Recolhido key={p.id} titulo={`Lançamentos de ${p.nome}`} lado={plural(l.length, "item", "itens")}>
            {l.length === 0 && <p className="nota">Nada neste mês.</p>}
            <ul className="lista">
              {l.map((x) => <Linha key={x.id} icone={<IconeCategoria l={x} />} titulo={x.descricao} tom={x.tipo === "entrada" ? "entrada" : x.pago === false ? "apagado" : undefined}
                detalhe={`${dataCurta(x.data)}${x.meio === "beneficio" ? " · VR/VA" : ""}${x.tipo === "saida" && x.pago === false ? " · a pagar" : ""}`} valor={`${x.tipo === "entrada" ? "+" : "−"}${reais(x.valor)}`} />)}
            </ul>
          </Recolhido>
        );
      })}
      <Painel titulo="O que eu mostro">
        <div className="opcoes" role="group" aria-label="O que eu mostro">
          {NIVEIS.map(([n, titulo, texto]) => (
            <button key={n} aria-pressed={meuNivel === n} className="opcao" onClick={() => void escolher(n)} disabled={meuNivel === null}>
              <span className="marca-radio" aria-hidden="true" /><span className="texto"><b>{titulo}</b><span>{texto}</span></span>
            </button>
          ))}
        </div>
        <p className="nota">O dinheiro da Casa todos sempre veem. Isto vale só para as suas finanças.</p>
      </Painel>
    </>
  );
}
