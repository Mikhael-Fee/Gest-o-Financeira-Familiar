import { useState, type ReactNode } from "react";
import type { Despesa } from "./casa";
import { hojeISO, mesDe, type Meio } from "./lancamentos";
import { lerValor, reais } from "./dinheiro";
import { Campo, CampoValor, Folha, Segmento } from "./Folha";
import { useApp } from "./contexto";
import { dataValida, paraTexto } from "./texto";

/** Conta da Casa (só os pais). */
export function FormDespesa({ despesa, topo, fechar }: { despesa?: Despesa; topo?: ReactNode; fechar: () => void }) {
  const { casa, mes, setMes, mudou, avisar, nomeDe } = useApp();
  const [valor, setValor] = useState(paraTexto(despesa?.valor));
  const [descricao, setDescricao] = useState(despesa?.descricao ?? "");
  const [data, setData] = useState(despesa?.data ?? (mes === mesDe(hojeISO()) ? hojeISO() : `${mes}-01`));
  const [meio, setMeio] = useState<Meio>(despesa?.meio ?? "dinheiro");
  const [paga, setPaga] = useState(false);
  const centavos = lerValor(valor);
  return (
    <Folha titulo={despesa ? "Conta da Casa" : "Adicionar"} topo={topo} fechar={fechar} textoSalvar={centavos !== null ? `Salvar ${reais(centavos)}` : "Salvar"} textoApagar="Apagar conta"
      apagar={despesa ? async () => { await casa.apagarDespesa(despesa.id); fechar(); avisar("Conta apagada"); mudou(); } : undefined}
      salvar={async () => {
        if (centavos === null) return "Digite o valor, como 150,00.";
        if (!descricao.trim()) return "Escreva qual é a conta.";
        if (!dataValida(data)) return "Escolha a data.";
        await casa.salvarDespesa({ id: despesa?.id, data, descricao: descricao.trim(), valor: centavos, meio, ...(despesa ? {} : { paga }) });
        fechar();
        avisar(despesa ? "Conta alterada" : paga ? "Conta paga salva" : "Conta salva em “Contas para pagar”");
        setMes(mesDe(data));
        mudou();
      }}>
      <CampoValor foco={!despesa} rotulo="Quanto?" valor={valor} mudar={setValor} />
      <Campo rotulo="Qual conta?"><input value={descricao} maxLength={80} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: Luz" /></Campo>
      <Campo rotulo={paga ? "Quando pagou?" : "Vence quando?"}><input type="date" value={data} onChange={(e) => setData(e.target.value)} /></Campo>
      <div className="campo"><span>Paga com</span><Segmento rotulo="Paga com" valor={meio} mudar={setMeio} opcoes={[["dinheiro", "Dinheiro"], ["beneficio", "VR/VA"]]} /></div>
      {!despesa && <div className="campo"><span>Já pagou?</span><Segmento rotulo="Já pagou" valor={paga ? "sim" : "nao"} mudar={(v) => setPaga(v === "sim")} opcoes={[["nao", "Ainda vou pagar"], ["sim", "Já paguei"]]} /></div>}
      {despesa?.pagaPor && <p className="nota">{nomeDe(despesa.pagaPor)} pagou esta conta. Ela conta como ajuda.</p>}
    </Folha>
  );
}
