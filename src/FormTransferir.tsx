import { useEffect, useRef, useState, type ReactNode } from "react";
import { hojeISO, mesDe, type Lancamento, type Meio } from "./lancamentos";
import { lerValor, reais } from "./dinheiro";
import type { Forma } from "./casa";
import { Campo, CampoValor, Fichas, Folha, Marcar, Segmento } from "./Folha";
import { useApp, type Lancar } from "./contexto";
import { dataValida, paraTexto } from "./texto";

const CASA = "casa";

/** Passar dinheiro: de mim para a Casa ou para alguém; os pais também da Casa para alguém. */
export function FormTransferir({ inicial, topo, fechar }: { inicial: Extract<Lancar, { modo: "transferir" }>; topo?: ReactNode; fechar: () => void }) {
  const { repo, casa, transf, transferencias, perfil: eu, familia, gerencia, nomeDe, mudou, avisar, lancar } = useApp();
  const entrePessoas = transferencias !== null;
  const [daCasa, setDaCasa] = useState(false);
  const [para, setPara] = useState<string | null>(inicial.para ?? (entrePessoas ? null : CASA));
  const [valor, setValor] = useState(paraTexto(inicial.valor));
  const [meio, setMeio] = useState<Meio>(inicial.meio ?? "dinheiro");
  const [forma, setForma] = useState<Forma>(inicial.forma ?? "enviado");
  const [descricao, setDescricao] = useState("");
  const [data, setData] = useState(hojeISO());
  const [minhas, setMinhas] = useState<boolean | null>(null);
  const [doMes, setDoMes] = useState<Lancamento[]>([]);
  const [devo, setDevo] = useState(0);
  const gravou = useRef(false);

  const paraCasa = para === CASA;
  const centavos = lerValor(valor);
  const pessoas = familia.filter((p) => daCasa || p.id !== eu.id);
  const destinos: [string, string][] = [...(daCasa ? [] : [[CASA, "Casa"] as [string, string]]), ...(entrePessoas ? pessoas.map((p): [string, string] => [p.id, p.id === eu.id ? "Eu" : p.nome]) : [])];

  useEffect(() => { if (dataValida(data)) repo.listar(mesDe(data)).then(setDoMes).catch(() => {}); }, [repo, data]);
  useEffect(() => {
    setDevo(0);
    if (!para || paraCasa || daCasa) return;
    const m = mesDe(hojeISO());
    repo.devo().then((l) => setDevo(l.filter((x) => x.dono === para && !x.pagamentoInformadoEm && mesDe(x.data) <= m).reduce((s, x) => s + x.valor, 0))).catch(() => {});
  }, [repo, para, paraCasa, daCasa]);

  // Já existe uma saída igual para a Casa neste mês? Então só avisa a Casa, sem descontar de novo.
  const jaLancou = paraCasa && centavos !== null && doMes.some((l) => l.tipo === "saida" && l.categoria === "Casa" && l.valor === centavos && l.meio === meio);
  const lancarMinha = minhas ?? !jaLancou;

  async function salvar(): Promise<string | void> {
    if (!para) return "Escolha para quem vai o dinheiro.";
    if (centavos === null) return "Digite o valor, como 150,00.";
    if (!dataValida(data)) return "Escolha a data.";
    const texto = descricao.trim();
    if (paraCasa) {
      if (forma === "pago_direto" && !gerencia && !texto) return "Escreva qual conta você pagou.";
      const nome = texto || "Ajuda";
      if (!gravou.current) {
        if (gerencia) await casa.registrarEntrada(eu.id, { data, descricao: nome, valor: centavos, meio });
        else await casa.informarAjuda(eu.id, { data, descricao: nome, valor: centavos, meio, forma });
        gravou.current = true;
      }
      if (lancarMinha) await repo.salvar({ data, descricao: texto || "Ajuda para a Casa", categoria: "Casa", valor: centavos, tipo: "saida", meio });
      fechar();
      avisar(gerencia ? "Entrou no dinheiro da Casa" : "A Casa foi avisada. Seus pais confirmam");
    } else {
      await transf.enviar({ para, valor: centavos, meio, data, descricao: texto || null, daCasa });
      fechar();
      avisar(para === eu.id ? "Pronto. Confirme em “A receber”" : `${nomeDe(para)} vai confirmar quando receber`);
    }
    mudou();
  }

  const resumo = !para || centavos === null ? null
    : paraCasa ? (gerencia ? "Entra no dinheiro da Casa na hora." : "Seus pais confirmam quando virem.")
    : <>Sai {daCasa ? "do dinheiro da Casa" : "do seu mês"} agora. Entra para {para === eu.id ? "você" : nomeDe(para)} depois do “Recebi”.</>;

  return (
    <Folha titulo="Transferir" topo={topo} fechar={fechar} salvar={salvar} resumo={resumo} textoSalvar={centavos !== null ? `Transferir ${reais(centavos)}` : "Transferir"}>
      <CampoValor foco rotulo="Quanto?" valor={valor} mudar={setValor} />
      {gerencia && entrePessoas && (
        <div className="campo"><span>De onde sai?</span>
          <Segmento rotulo="De onde sai" valor={daCasa ? "casa" : "meu"} mudar={(v) => { setDaCasa(v === "casa"); if (para === (v === "casa" ? CASA : eu.id)) setPara(null); }} opcoes={[["meu", "Do meu dinheiro"], ["casa", "Do dinheiro da Casa"]]} />
        </div>
      )}
      <div className="campo"><span>Para quem?</span><Fichas rotulo="Para quem" valor={para} mudar={setPara} opcoes={destinos} /></div>
      {devo > 0 && para && (
        <div className="previa">
          <p>Você deve <b>{reais(devo)}</b> a {nomeDe(para)} por compras no cartão. Se este dinheiro é para isso, faça o acerto, assim a dívida some.</p>
          <button type="button" className="btn tom" onClick={() => { fechar(); lancar({ modo: "acerto", tipo: "paguei", pessoa: para }); }}>Fazer o acerto</button>
        </div>
      )}
      {paraCasa && !gerencia && (
        <div className="campo"><span>Como ajudou?</span>
          <Segmento rotulo="Como ajudou" valor={forma} mudar={setForma} opcoes={[["enviado", "Mandei o dinheiro"], ["pago_direto", "Paguei uma conta"]]} />
        </div>
      )}
      <div className="campo"><span>Em quê?</span><Segmento rotulo="Forma" valor={meio} mudar={setMeio} opcoes={[["dinheiro", "Pix ou dinheiro"], ["beneficio", "VR/VA"]]} /></div>
      <Campo rotulo={paraCasa && forma === "pago_direto" && !gerencia ? "Qual conta você pagou?" : "Para quê? (opcional)"}>
        <input value={descricao} maxLength={60} onChange={(e) => setDescricao(e.target.value)} placeholder={paraCasa ? "Ex.: Ajuda do mês" : "Ex.: Farmácia"} />
      </Campo>
      <Campo rotulo="Quando?"><input type="date" value={data} onChange={(e) => setData(e.target.value)} /></Campo>
      {paraCasa && (
        <>
          <Marcar marcado={lancarMinha} mudar={setMinhas}>Descontar também do meu mês</Marcar>
          {jaLancou && <p className="nota alerta">Você já lançou uma saída igual para a Casa neste mês. Marque só se for outra.</p>}
        </>
      )}
      {!entrePessoas && <p className="nota">Transferir para uma pessoa ainda não está ligado. Falta uma atualização no banco de dados.</p>}
    </Folha>
  );
}
