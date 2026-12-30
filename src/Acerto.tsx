import { useEffect, useRef, useState } from "react";
import { hojeISO, mesDe, type Lancamento } from "./lancamentos";
import { reais } from "./dinheiro";
import { Campo, Folha, Marcar } from "./Folha";
import { useApp } from "./contexto";
import { dataCurta, dataValida, msgErro } from "./texto";

/** Acertar compras de cartão emprestado: "Recebi" (dono do cartão) ou "Paguei" (quem comprou). */
export function Acerto({ tipo, pessoa, fechar }: { tipo: "recebi" | "paguei"; pessoa: string; fechar: () => void }) {
  const { repo, mes, nomeDe, mudou, avisar } = useApp();
  const nome = nomeDe(pessoa);
  const [itens, setItens] = useState<Lancamento[] | null>(null);
  const [erro, setErro] = useState("");
  const [marcados, setMarcados] = useState<string[]>([]);
  const [data, setData] = useState(hojeISO());
  const [lancar, setLancar] = useState(true);
  const avisou = useRef(false); // o aviso já foi gravado: se a saída falhar, tentar de novo não avisa duas vezes

  useEffect(() => {
    const buscar = tipo === "recebi" ? repo.aReceber().then((l) => l.filter((x) => x.deQuem === pessoa)) : repo.devo().then((l) => l.filter((x) => x.dono === pessoa && !x.pagamentoInformadoEm));
    buscar.then((l) => {
      const ate = l.filter((x) => mesDe(x.data) <= mes);
      const avisadas = ate.filter((x) => x.pagamentoInformadoEm);
      setItens(ate);
      setMarcados((avisadas.length ? avisadas : ate).map((x) => x.id));
      if (avisadas.length) setData(avisadas.map((x) => x.pagamentoInformadoEm!).sort().pop()!);
    }).catch((e) => setErro(msgErro(e)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const escolhidas = (itens ?? []).filter((l) => marcados.includes(l.id));
  const total = escolhidas.reduce((s, l) => s + l.valor, 0);

  async function salvar(): Promise<string | void> {
    if (!escolhidas.length) return "Marque pelo menos uma compra.";
    if (!dataValida(data)) return "Escolha a data.";
    if (tipo === "recebi") await repo.registrarReembolso(marcados, data, `Reembolso de ${nome}`);
    else {
      if (!avisou.current) await repo.informarPagamento(marcados, data);
      avisou.current = true;
      if (lancar)
        await repo.salvarVarios(escolhidas.map((l) => ({
          data, descricao: `${l.descricao} (cartão de ${nome})`.slice(0, 80), categoria: l.categoria, valor: l.valor, tipo: "saida" as const, meio: "dinheiro" as const,
        })));
    }
    fechar();
    avisar(tipo === "recebi" ? `${reais(total)} de ${nome} entrou` : `${nome} vai ver que você pagou`);
    mudou();
  }

  return (
    <Folha titulo={tipo === "recebi" ? `Recebi de ${nome}` : `Paguei a ${nome}`} fechar={fechar} salvar={salvar}
      textoSalvar={tipo === "recebi" ? `Recebi ${reais(total)}` : `Paguei ${reais(total)}`}
      resumo={tipo === "recebi" ? "Entra na sua sobra do mês." : `${nome} recebe o aviso e confirma.`}>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {!itens && !erro && <p className="nota">Carregando…</p>}
      <ul className="lista">
        {itens?.map((l) => (
          <li key={l.id}>
            <label className="item marcar-item">
              <input type="checkbox" disabled={avisou.current} checked={marcados.includes(l.id)} onChange={(e) => setMarcados(e.target.checked ? [...marcados, l.id] : marcados.filter((x) => x !== l.id))} />
              <span className="texto"><b>{l.descricao}</b><span>fatura {dataCurta(l.data)}{l.parcelas && l.parcelas > 1 ? `, parcela ${l.parcela} de ${l.parcelas}` : ""}{l.pagamentoInformadoEm ? `, disse que pagou ${dataCurta(l.pagamentoInformadoEm)}` : ""}</span></span>
              <span className="valor">{reais(l.valor)}</span>
            </label>
          </li>
        ))}
      </ul>
      <Campo rotulo={tipo === "recebi" ? "Quando recebeu?" : "Quando pagou?"}><input type="date" value={data} onChange={(e) => setData(e.target.value)} /></Campo>
      {tipo === "paguei" && <Marcar marcado={lancar} mudar={setLancar}>Lançar como saída nas minhas finanças</Marcar>}
    </Folha>
  );
}
