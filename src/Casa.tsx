import { useEffect, useMemo, useState } from "react";
import { hojeISO, mesDe, type Meio } from "./lancamentos";
import { lerValor, reais } from "./dinheiro";
import { resumirCasa, type Ajuda, type AjudaDoFilho, type Combinado, type DadosCasa, type Despesa } from "./casa";
import { Campo, CampoValor, Fichas, Folha, Segmento } from "./Folha";
import { FormDespesa } from "./FormDespesa";
import { IconeDespesa, Inicial } from "./icones";
import { Linha, Painel, Recolhido } from "./Linha";
import { useApp } from "./contexto";
import { dataCurta, dataValida, mesSo, msgErro, paraTexto, plural } from "./texto";
import type { Perfil } from "./tipos";

type Aberto = { tipo: "entrada" } | { tipo: "despesa"; despesa?: Despesa } | { tipo: "combinado"; filho: Perfil; atual: Combinado | null } | { tipo: "ajuda"; ajuda: Ajuda };
const noMeio = (a: { meio: Meio }) => (a.meio === "beneficio" ? "VR/VA" : "dinheiro");

/** O dinheiro da Casa. Os pais cuidam das contas; os filhos veem a própria ajuda primeiro. */
export function Casa() {
  const { casa, perfil: eu, familia, gerencia, nomeDe, mes, versao, mudou, avisar, lancar } = useApp();
  const [dados, setDados] = useState<DadosCasa | null>(null);
  const [erro, setErro] = useState("");
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => setDados(null), [mes]);
  useEffect(() => {
    let v = true;
    casa.carregar(mes).then((d) => v && (setDados(d), setErro(""))).catch((e) => v && setErro(msgErro(e)));
    return () => { v = false; };
  }, [casa, mes, versao]);
  const r = useMemo(() => (dados ? resumirCasa(dados, familia, mes) : null), [dados, familia, mes]);

  if (erro) return <div className="painel"><p className="erro" role="alert">{erro}</p><button className="btn tom" onClick={mudou}>Tentar de novo</button></div>;
  if (!r || !dados) return <p className="nota">Carregando a Casa…</p>;

  const fazer = async (acao: () => Promise<void>, texto: string, desfazer: () => Promise<void>) => {
    if (ocupado) return;
    setOcupado(true);
    try { await acao(); avisar(texto, desfazer); } catch (e) { avisar(msgErro(e)); }
    setOcupado(false);
    mudou();
  };
  const hoje = hojeISO();
  const esperando = dados.ajudas.filter((a) => a.status === "informado");
  const confirmadas = dados.ajudas.filter((a) => a.status === "confirmado");
  const aPagar = [...(dados.atrasadas ?? []), ...dados.despesas.filter((d) => d.status === "a_pagar")];
  const pagas = dados.despesas.filter((d) => d.status === "paga");
  const minha = r.porFilho.find((f) => f.perfil.id === eu.id);
  const faltaDinheiro = r.aPagar - r.aPagarBeneficio;

  const situacao = (
    <section className="destaque azulejo">
      <span className="destaque-topo">{r.caixaDinheiro < 0 ? "Faltou dinheiro na Casa" : "Dinheiro da Casa"}</span>
      <span className="saldo">{reais(r.caixaDinheiro)}</span>
      <span className="destaque-pe">
        <span><small>Falta pagar</small><b>{reais(faltaDinheiro)}</b>{r.aPagarBeneficio > 0 && <small>e {reais(r.aPagarBeneficio)} em VR/VA</small>}</span>
        <span className="vr"><small>VR/VA</small><b>{reais(r.caixaBeneficio)}</b></span>
      </span>
      <small className="destaque-nota">O que entrou menos o que foi pago em {mesSo(mes)}</small>
    </section>
  );

  const contas = (
    <Painel titulo="Contas para pagar" lado={gerencia && <button className="btn tom" onClick={() => setAberto({ tipo: "despesa" })}>+ Conta</button>}>
      {aPagar.length === 0 && <p className="nota">{pagas.length ? "Tudo pago neste mês." : `Nenhuma conta em ${mesSo(mes)}.`}</p>}
      <ul className="lista">
        {aPagar.map((d) => {
          const venceu = d.data < hoje;
          return <Linha key={d.id} icone={<IconeDespesa descricao={d.descricao} />} titulo={d.descricao} detalhe={venceu ? `Atrasada, era ${dataCurta(d.data)}` : `Vence ${dataCurta(d.data)}`} alerta={venceu}
            valor={<>{reais(d.valor)}{d.meio === "beneficio" && <small> VR/VA</small>}</>} abrir={gerencia ? () => setAberto({ tipo: "despesa", despesa: d }) : undefined}
            acao={gerencia && <button className="btn tom" disabled={ocupado} onClick={() => void fazer(() => casa.marcarPaga(d.id), `${d.descricao}: paga`, () => casa.marcarPaga(d.id, false))}>Paguei</button>} />;
        })}
      </ul>
    </Painel>
  );

  const quadroAjuda = (f: AjudaDoFilho) => {
    const ok = (meio: Meio) => confirmadas.filter((a) => a.quem === f.perfil.id && a.meio === meio).reduce((s, a) => s + a.valor, 0);
    const c = f.combinado;
    return (
      <div key={f.perfil.id} className="filho">
        <div className="cabeca"><b>{f.perfil.id === eu.id ? "Combinado do mês" : f.perfil.nome}</b>
          {(gerencia || f.perfil.id === eu.id) && <button className="link" onClick={() => setAberto({ tipo: "combinado", filho: f.perfil, atual: c })}>{c ? "Mudar combinado" : "Definir combinado"}</button>}</div>
        <Progresso rotulo="Dinheiro" enviado={f.dinheiro} confirmado={ok("dinheiro")} meta={c?.dinheiro ?? null} />
        <Progresso rotulo={c?.beneficioNome ?? "VR/VA"} enviado={f.beneficio} confirmado={ok("beneficio")} meta={c ? c.beneficio : null} />
      </div>
    );
  };
  const linhaAjuda = (a: Ajuda, acao?: React.ReactNode) => (
    <Linha key={a.id} icone={<Inicial nome={nomeDe(a.quem)} />} titulo={gerencia || a.quem !== eu.id ? `${nomeDe(a.quem)}: ${a.descricao}` : a.descricao} detalhe={`${a.forma === "pago_direto" ? "Pagou uma conta" : "Mandou"}, ${noMeio(a)}, ${dataCurta(a.data)}`} valor={reais(a.valor)}
      abrir={gerencia || (a.quem === eu.id && a.status === "informado") ? () => setAberto({ tipo: "ajuda", ajuda: a }) : undefined} acao={acao} />
  );
  const recolhidos = (
    <>
      {pagas.length > 0 && (
        <Recolhido titulo="Contas pagas" lado={reais(r.pagoTotal)}>
          <ul className="lista">
            {pagas.map((d) => <Linha key={d.id} icone={<IconeDespesa descricao={d.descricao} />} titulo={d.descricao} detalhe={`${dataCurta(d.data)}, ${d.pagaPor ? `paga por ${nomeDe(d.pagaPor)}` : noMeio(d)}`} valor={reais(d.valor)} tom="apagado" abrir={gerencia ? () => setAberto({ tipo: "despesa", despesa: d }) : undefined} />)}
          </ul>
        </Recolhido>
      )}
      <Recolhido titulo="Dinheiro que entrou" lado={plural(confirmadas.length, "entrada", "entradas")}>
        {confirmadas.length === 0 && <p className="nota">Nada confirmado em {mesSo(mes)}.</p>}
        <ul className="lista">{confirmadas.map((a) => linhaAjuda(a))}</ul>
        {gerencia && <button className="btn tom" onClick={() => setAberto({ tipo: "entrada" })}>+ Entrada</button>}
      </Recolhido>
    </>
  );

  return (
    <>
      {gerencia ? (
        <>
          {situacao}
          {esperando.length > 0 && (
            <Painel titulo="Chegou esta ajuda?">
              <ul className="lista">{esperando.map((a) => linhaAjuda(a, <button className="btn tom" disabled={ocupado} onClick={() => void fazer(() => casa.confirmarAjuda(a.id), `Ajuda de ${nomeDe(a.quem)} confirmada`, () => casa.confirmarAjuda(a.id, false))}>Recebi</button>))}</ul>
            </Painel>
          )}
          {contas}
          <Painel titulo="Ajuda dos filhos">
            {r.porFilho.length === 0 && <p className="nota">Nenhum filho cadastrado.</p>}
            {r.porFilho.map(quadroAjuda)}
          </Painel>
        </>
      ) : (
        <>
          <Painel titulo="Sua ajuda">
            {minha && quadroAjuda(minha)}
            <div className="duas">
              <button className="btn" onClick={() => lancar({ modo: "transferir", para: "casa", solto: true, ...(minha?.faltaDinheiro ? { valor: minha.faltaDinheiro } : minha?.faltaBeneficio ? { valor: minha.faltaBeneficio, meio: "beneficio" as const } : {}) })}>Já mandei</button>
              <button className="btn tom" onClick={() => lancar({ modo: "transferir", para: "casa", solto: true, forma: "pago_direto" })}>Paguei uma conta</button>
            </div>
            {esperando.some((a) => a.quem === eu.id) && <><p className="sub-titulo">Esperando seus pais confirmarem</p><ul className="lista">{esperando.filter((a) => a.quem === eu.id).map((a) => linhaAjuda(a))}</ul></>}
          </Painel>
          {situacao}
          {contas}
          {r.porFilho.length > 1 && <Recolhido titulo="Ajuda de todos">{r.porFilho.filter((f) => f.perfil.id !== eu.id).map(quadroAjuda)}</Recolhido>}
        </>
      )}
      {recolhidos}

      {aberto?.tipo === "despesa" && <FormDespesa despesa={aberto.despesa} fechar={() => setAberto(null)} />}
      {aberto?.tipo === "entrada" && <FormEntrada fechar={() => setAberto(null)} />}
      {aberto?.tipo === "combinado" && <FormCombinado filho={aberto.filho} atual={aberto.atual} fechar={() => setAberto(null)} />}
      {aberto?.tipo === "ajuda" && (
        <Folha titulo={aberto.ajuda.status === "informado" ? "Ajuda esperando confirmação" : "Entrada da Casa"} fechar={() => setAberto(null)} soLer
          textoApagar="Apagar" apagar={async () => { await casa.apagarAjuda(aberto.ajuda); setAberto(null); avisar("Apagada"); mudou(); }}>
          <dl className="contas"><dt>{nomeDe(aberto.ajuda.quem)}</dt><dd>{reais(aberto.ajuda.valor)}</dd><dt>{aberto.ajuda.descricao}</dt><dd>{dataCurta(aberto.ajuda.data)}</dd></dl>
          <p className="nota">Valor errado? Apague e lance de novo.{aberto.ajuda.forma === "pago_direto" ? " A conta paga também sai da Casa." : ""} Se você descontou do seu mês, apague lá também.</p>
          {gerencia && aberto.ajuda.status === "confirmado" && aberto.ajuda.forma === "enviado" && !familia.some((p) => p.id === aberto.ajuda.quem && p.papel === "responsavel") &&
            <button type="button" className="link" onClick={() => { const a = aberto.ajuda; setAberto(null); void fazer(() => casa.confirmarAjuda(a.id, false), "Voltou a esperar confirmação", () => casa.confirmarAjuda(a.id)); }}>Não chegou ainda</button>}
        </Folha>
      )}
    </>
  );
}

function Progresso({ rotulo, enviado, confirmado, meta }: { rotulo: string; enviado: number; confirmado: number; meta: number | null }) {
  const completo = meta !== null && meta > 0 && confirmado >= meta;
  const parte = (v: number) => `${meta ? Math.min(100, (v / meta) * 100) : v ? 100 : 0}%`;
  if (meta === 0 && !enviado) return null;
  return (
    <div className="progresso">
      <span className="barra-topo"><span>{rotulo}</span><b>{reais(enviado)}{meta ? ` de ${reais(meta)}` : meta === null ? ", varia" : ""}{completo ? " ✓" : ""}</b></span>
      <span className="trilho" aria-hidden="true"><i className="espera" style={{ width: parte(enviado) }} /><i style={{ width: parte(confirmado) }} /></span>
      {enviado > confirmado && <span className="nota">{reais(enviado - confirmado)} esperando confirmação</span>}
    </div>
  );
}

function FormEntrada({ fechar }: { fechar: () => void }) {
  const { casa, perfil: eu, familia, mes, setMes, mudou, avisar } = useApp();
  const [quem, setQuem] = useState(eu.id);
  const [meio, setMeio] = useState<Meio>("dinheiro");
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [data, setData] = useState(mes === mesDe(hojeISO()) ? hojeISO() : `${mes}-01`);
  return (
    <Folha titulo="Entrou dinheiro na Casa" fechar={fechar} resumo="Entra já confirmado." salvar={async () => {
      const v = lerValor(valor);
      if (v === null) return "Digite o valor, como 150,00.";
      if (!dataValida(data)) return "Escolha a data.";
      await casa.registrarEntrada(quem, { data, descricao: descricao.trim() || (meio === "beneficio" ? "VR/VA" : "Entrada"), valor: v, meio });
      fechar(); avisar("Entrada salva"); setMes(mesDe(data)); mudou();
    }}>
      <CampoValor foco rotulo="Quanto?" valor={valor} mudar={setValor} />
      <div className="campo"><span>De quem?</span><Fichas rotulo="De quem" valor={quem} mudar={setQuem} opcoes={familia.map((p) => [p.id, p.id === eu.id ? "Eu" : p.nome])} /></div>
      <div className="campo"><span>Em quê?</span><Segmento rotulo="Forma" valor={meio} mudar={setMeio} opcoes={[["dinheiro", "Dinheiro"], ["beneficio", "VR/VA"]]} /></div>
      <Campo rotulo="O que é? (opcional)"><input value={descricao} maxLength={80} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: Salário" /></Campo>
      <Campo rotulo="Quando?"><input type="date" value={data} onChange={(e) => setData(e.target.value)} /></Campo>
    </Folha>
  );
}

function FormCombinado({ filho, atual, fechar }: { filho: Perfil; atual: Combinado | null; fechar: () => void }) {
  const { casa, mudou, avisar } = useApp();
  const [varia, setVaria] = useState(atual ? atual.dinheiro === null : false);
  const [dinheiro, setDinheiro] = useState(paraTexto(atual?.dinheiro));
  const [nome, setNome] = useState(atual?.beneficioNome ?? "VR");
  const [beneficio, setBeneficio] = useState(paraTexto(atual?.beneficio));
  return (
    <Folha titulo={`Combinado de ${filho.nome}`} fechar={fechar} salvar={async () => {
      const zero = (t: string) => /^0*([.,]0{0,2})?$/.test(t.trim());
      const d = varia ? null : zero(dinheiro) && dinheiro.trim() ? 0 : lerValor(dinheiro);
      if (!varia && d === null) return "Digite o valor em dinheiro ou marque que varia.";
      const b = zero(beneficio) ? 0 : lerValor(beneficio);
      if (b === null) return "Confira o valor do VR/VA.";
      await casa.salvarCombinado({ filho: filho.id, dinheiro: d, beneficioNome: nome, beneficio: b });
      fechar(); avisar("Combinado salvo"); mudou();
    }}>
      <div className="campo"><span>Dinheiro todo mês</span><Segmento rotulo="Dinheiro" valor={varia ? "varia" : "fixo"} mudar={(v) => setVaria(v === "varia")} opcoes={[["fixo", "Valor fixo"], ["varia", "Varia"]]} /></div>
      {!varia && <Campo rotulo="Quanto em dinheiro (R$)"><input inputMode="decimal" value={dinheiro} onChange={(e) => setDinheiro(e.target.value)} placeholder="0,00" /></Campo>}
      <div className="campo"><span>Benefício</span><Segmento rotulo="Benefício" valor={nome} mudar={setNome} opcoes={[["VR", "VR"], ["VA", "VA"], ["VR + VA", "VR + VA"]]} /></div>
      <Campo rotulo={`Quanto de ${nome} (R$)`}><input inputMode="decimal" value={beneficio} onChange={(e) => setBeneficio(e.target.value)} placeholder="0,00" /></Campo>
    </Folha>
  );
}
