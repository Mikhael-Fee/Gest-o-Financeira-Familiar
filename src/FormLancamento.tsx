import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CATEGORIAS, dividirTotal, hojeISO, mesDe, somarMes, type Lancamento, type Pagamento, type Tipo } from "./lancamentos";
import { lerValor, reais } from "./dinheiro";
import type { NovoLancamento } from "./repositorio";
import type { Forma } from "./casa";
import { datasDoLancamento, diaDoMes, gerarParcelas, nomeCartao, nomeEmprestado, vencimentoDaCompra } from "./cartoes";
import { Campo, CampoValor, Fichas, Folha, Marcar, Segmento } from "./Folha";
import { FormCartao } from "./FormCartao";
import { DesenhoCategoria } from "./icones";
import { comCor, corBanco } from "./cores";
import { useApp } from "./contexto";
import { dataCurta, dataValida, mesSo, paraTexto, plural } from "./texto";

type ParaCasa = Forma | "nao";
/** "pendente" = ainda não pagou: fica em "A pagar" e não desconta. */
type Como = "dinheiro" | "debito" | "credito" | "beneficio" | "pendente";
const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
const normal = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

const PRINCIPAIS = ["Alimentação", "Casa", "Transporte", "Compras", "Saúde", "Lazer", "Educação"];
const PARCELAS = ["1", "2", "3", "6", "10", "12"];

export function FormLancamento({ inicial, topo, mudarTipo, fechar }: {
  inicial: NovoLancamento;
  topo?: ReactNode;
  /** Avisa quem desenha o topo (Gastei / Recebi). */
  mudarTipo?: Tipo;
  fechar: () => void;
}) {
  const { repo, casa, perfil: eu, familia, nomeDe, gerencia, cartoes: meus, queUso, mudou, avisar, setMes } = useApp();
  const cartoes = useMemo(() => [...meus, ...queUso], [meus, queUso]);
  const editando = Boolean(inicial.id);
  const doFixo = Boolean(inicial.recorrenteId);
  const ehParcela = editando && (inicial.parcelas ?? 1) > 1;
  const noCartaoDeOutro = Boolean(inicial.dono);
  // Pix, débito e VR/VA já saíram na hora. Num gasto novo nada vem marcado: o app não desconta sem a pessoa dizer.
  const comoInicial: Como | null = inicial.tipo === "saida" && inicial.pagamento !== "credito" && inicial.pago === false ? "pendente"
    : inicial.meio === "beneficio" ? "beneficio" : (inicial.pagamento as Como) ?? (inicial.tipo === "saida" && !editando && !doFixo ? null : "dinheiro");

  const [tipo, setTipo] = useState<Tipo>(inicial.tipo);
  const [como, setComoCru] = useState<Como | null>(comoInicial);
  const [cartaoId, setCartaoCru] = useState(inicial.cartaoId ?? "");
  const [descricao, setDescricao] = useState(inicial.descricao);
  const [valor, setValor] = useState(paraTexto(inicial.valor));
  const [categoria, setCategoria] = useState(inicial.categoria);
  const [data, setData] = useState(inicial.dataCompra ?? inicial.data);
  const [outraData, setOutraData] = useState(![hojeISO(), ontem()].includes(inicial.dataCompra ?? inicial.data));
  const [parcelas, setParcelas] = useState(String(inicial.parcelas ?? 1));
  const [outraParcela, setOutraParcela] = useState(false);
  const [jaComecou, setJaComecou] = useState(false);
  const [parcelaAtual, setParcelaAtual] = useState("1");
  const [mesFatura, setMesFatura] = useState(mesDe(hojeISO()));
  const [paraCasa, setParaCasa] = useState<ParaCasa>("enviado");
  const [deQuem, setDeQuem] = useState(inicial.deQuem ?? "");
  const [repetir, setRepetir] = useState(false);
  const [valorE, setValorE] = useState<"total" | "parcela">("total");
  const [maisCategorias, setMaisCategorias] = useState(false);
  const [novoCartao, setNovoCartao] = useState(false);
  // Só no crédito: a fatura desta compra já foi paga?
  const [faturaPaga, setFaturaPaga] = useState(editando && inicial.pago !== false);
  const mexeu = useRef({ categoria: false, como: false });

  const usaveis = (c: Como | null) => cartoes.filter((k) => (c === "credito" ? k.temCredito : k.temDebito && !k.dono));
  const escolherCartao = (id: string) => {
    setCartaoCru(id);
    // Cartão que outra pessoa costuma usar: a compra já vem marcada como dela.
    const k = cartoes.find((c) => c.id === id);
    if (!editando && !doFixo) setDeQuem(k?.usadoPor && k.usadoPor !== eu.id ? k.usadoPor : "");
  };
  const escolherComo = (c: Como) => {
    mexeu.current.como = true;
    if (c !== "credito" && c !== "debito") { setComoCru(c); return; }
    setComoCru(c);
    const op = usaveis(c);
    if (!op.some((k) => k.id === cartaoId)) escolherCartao(op[0]?.id ?? "");
    if (c === "credito" && como !== "credito") setFaturaPaga(false);
  };
  const trocarTipo = (t: Tipo) => {
    setTipo(t);
    if (!CATEGORIAS[t].includes(categoria)) setCategoria(CATEGORIAS[t][0]);
    if (t === "entrada" && como !== "beneficio") setComoCru("dinheiro");
    if (t === "saida" && tipo === "entrada" && !editando) setComoCru(null);
  };
  useEffect(() => { if (mudarTipo && mudarTipo !== tipo) trocarTipo(mudarTipo); }, [mudarTipo]); // eslint-disable-line react-hooks/exhaustive-deps

  // Já lançou algo com o mesmo nome? Repete a categoria e a forma, se a pessoa ainda não mexeu nelas.
  const [recentes, setRecentes] = useState<Lancamento[]>([]);
  useEffect(() => {
    if (editando || doFixo || noCartaoDeOutro) return;
    const m = mesDe(hojeISO());
    repo.listarIntervalo(somarMes(m, -3), m).then((l) => setRecentes([...l].reverse())).catch(() => {});
  }, [repo, editando, doFixo, noCartaoDeOutro]);
  const escrever = (t: string) => {
    setDescricao(t);
    const igual = t.trim().length > 2 ? recentes.find((l) => l.tipo === tipo && !l.reembolsoId && normal(l.descricao) === normal(t)) : undefined;
    if (!igual) return;
    if (!mexeu.current.categoria) setCategoria(igual.categoria);
    // Só repete o crédito, que não desconta na hora.
    if (!mexeu.current.como && igual.pagamento === "credito" && cartoes.some((k) => k.id === igual.cartaoId)) { setComoCru("credito"); setFaturaPaga(false); escolherCartao(igual.cartaoId!); }
  };

  const comCartao = tipo === "saida" && (como === "debito" || como === "credito");
  const opcoesCartao = usaveis(como);
  const cartao = comCartao ? cartoes.find((c) => c.id === cartaoId) : undefined;
  // Compra antiga num cartão que já foi removido: continua nele, sem trocar sozinha.
  const cartaoRemovido = editando && comCartao && !cartao && Boolean(cartaoId) && cartaoId === inicial.cartaoId;
  const donoCartao = comCartao && cartao?.dono && cartao.dono !== eu.id ? cartao.dono : null;
  const credito = tipo === "saida" && como === "credito" && !editando;
  const nParcelas = Math.max(1, Math.min(48, parseInt(parcelas, 10) || 1));
  const nAtual = Math.max(1, Math.min(nParcelas, parseInt(parcelaAtual, 10) || 1));
  const parcelado = credito && nParcelas > 1;
  const emAndamento = parcelado && jaComecou;
  const centavos = lerValor(valor);
  const deOutro = comCartao && Boolean(deQuem);
  const perguntaFatura = tipo === "saida" && como === "credito" && !parcelado && !donoCartao && !noCartaoDeOutro;
  const pago = tipo === "entrada" ? true : noCartaoDeOutro ? inicial.pago !== false : como === "credito" ? perguntaFatura && faturaPaga : como !== "pendente";
  // Conta de todo mês em débito ou VR/VA, ainda não paga: guarda a forma combinada.
  const formaGuardada = como === "pendente" && (editando || doFixo) && inicial.pagamento !== "credito";

  // Valor de cada parcela (1ª a n-ésima). Pelo total, os centavos que sobram ficam na 1ª.
  const valores = centavos === null ? [] : parcelado && valorE === "total" ? dividirTotal(centavos, nParcelas) : Array<number>(nParcelas).fill(centavos);
  const total = valores.reduce((a, b) => a + b, 0);
  const previa = useMemo(() => {
    if (!credito || !cartao?.diaFechamento || !cartao.diaVencimento || !dataValida(data)) return null;
    if (emAndamento && !/^\d{4}-\d{2}$/.test(mesFatura)) return null;
    const primeiro = emAndamento
      ? diaDoMes(Number(mesFatura.slice(0, 4)), Number(mesFatura.slice(5, 7)), cartao.diaVencimento)
      : vencimentoDaCompra(data, cartao.diaFechamento, cartao.diaVencimento);
    return gerarParcelas(primeiro, cartao.diaVencimento, emAndamento ? nAtual : 1, nParcelas);
  }, [credito, cartao, data, emAndamento, mesFatura, nAtual, nParcelas]);

  const podeRepetir = !editando && !parcelado && !donoCartao && !deOutro && !doFixo;
  // Ajuda para a Casa: só conta depois de paga (ou no crédito, que já é compromisso).
  const mostrarCasa = !gerencia && !editando && tipo === "saida" && categoria === "Casa" && !parcelado && !deOutro && !donoCartao && (pago || credito);

  // Se algo falhar no meio, tentar de novo continua de onde parou, sem gravar duas vezes.
  const feito = useRef<{ fixoId?: string; gravou?: boolean }>({});

  async function gravar(itens: NovoLancamento[], casaForma: ParaCasa, fixo: boolean) {
    const p = itens[0];
    if (fixo) {
      const d = p.dataCompra ?? p.data;
      feito.current.fixoId ??= await repo.salvarRecorrente({
        descricao: p.descricao, categoria: p.categoria, valor: p.valor, tipo: p.tipo, meio: p.meio, pagamento: p.pagamento ?? null,
        cartaoId: p.cartaoId ?? null, dia: Number(d.slice(8, 10)), desde: d.slice(0, 7), ativo: true,
      });
      itens = itens.map((i) => ({ ...i, recorrenteId: feito.current.fixoId, recorrenteMes: d.slice(0, 7) }));
    }
    if (!feito.current.gravou) {
      if (itens.length === 1) await repo.salvar(itens[0]);
      else await repo.salvarVarios(itens);
      feito.current.gravou = true;
    }
    if (casaForma !== "nao") await casa.informarAjuda(eu.id, { data: p.dataCompra ?? p.data, descricao: p.descricao, valor: p.valor, meio: p.meio, forma: casaForma });
    fechar();
    avisar(
      p.dono ? `Lançado no cartão de ${nomeDe(p.dono)}` : itens.length > 1 ? `${itens.length} parcelas lançadas` : casaForma !== "nao" ? "Salvo e avisado na Casa"
        : p.pagamento === "credito" && !p.id ? `Entrou na fatura de ${mesSo(mesDe(p.data))}` : fixo ? "Salvo. Vai aparecer todo mês" : p.id ? "Alterado" : "Salvo",
    );
    // Compra no crédito cai em outra fatura, mas a tela fica no mês em que a pessoa está.
    if (!p.dono && !p.id && p.pagamento !== "credito") setMes(mesDe(p.data));
    mudou();
  }

  async function enviar(): Promise<string | void> {
    if (centavos === null) return "Digite o valor, como 150,00.";
    if (!dataValida(data)) return "Escolha a data.";
    if (comCartao && !cartao && !cartaoRemovido) return "Escolha o cartão ou cadastre um.";
    if (!como) return "Diga como pagou ou escolha “Ainda não paguei”.";
    if (tipo === "saida" && !editando && !doFixo && como !== "pendente" && como !== "credito" && data > hojeISO()) return "A data ainda não chegou. Escolha “Ainda não paguei”.";
    const base: NovoLancamento = {
      id: inicial.id, tipo, descricao: descricao.trim() || categoria, valor: centavos, categoria, data,
      meio: formaGuardada ? inicial.meio : como === "beneficio" ? "beneficio" : "dinheiro",
      pagamento: comCartao ? (como as Pagamento) : formaGuardada ? inicial.pagamento ?? null : null, cartaoId: comCartao ? cartaoId : formaGuardada ? inicial.cartaoId ?? null : null,
      compraId: inicial.compraId ?? null, parcela: inicial.parcela ?? null, parcelas: inicial.parcelas ?? null, dataCompra: inicial.dataCompra ?? null,
      deQuem: donoCartao || noCartaoDeOutro ? eu.id : deOutro ? deQuem : null, reembolsoId: inicial.reembolsoId ?? null, pagamentoInformadoEm: inicial.pagamentoInformadoEm ?? null,
      recorrenteId: inicial.recorrenteId ?? null, recorrenteMes: inicial.recorrenteMes ?? null, pago,
      ...(donoCartao || noCartaoDeOutro ? { dono: donoCartao ?? inicial.dono } : {}),
    };
    if (editando) {
      // Editar mexe só nesta linha (numa compra parcelada, só nesta parcela, que fica na fatura dela).
      const datas = ehParcela || cartaoRemovido ? { data: inicial.data, dataCompra: inicial.dataCompra ?? null } : datasDoLancamento(data, base.pagamento === "credito", cartao);
      return gravar([{ ...base, ...datas }], "nao", false);
    }
    const casaForma = mostrarCasa ? paraCasa : "nao";
    const fixo = podeRepetir && repetir;
    if (!credito) return gravar([base], casaForma, fixo);
    if (!previa) return emAndamento ? "Escolha o mês da fatura." : "Confira o cartão e a data.";
    const compraId = novoId();
    return gravar(previa.map((p) => ({
      ...base, valor: valores[p.parcela - 1] ?? centavos, data: p.data, dataCompra: emAndamento ? null : data, compraId,
      parcela: nParcelas > 1 ? p.parcela : null, parcelas: nParcelas > 1 ? p.parcelas : null,
    })), casaForma, fixo);
  }

  const lista = CATEGORIAS[tipo];
  const curtas = tipo === "entrada" ? lista : PRINCIPAIS.includes(categoria) ? PRINCIPAIS : [...PRINCIPAIS.slice(0, 6), categoria];
  const visiveis = maisCategorias || tipo === "entrada" ? lista : curtas;
  const temMais = !ehParcela && ((comCartao && !donoCartao && !noCartaoDeOutro && !inicial.reembolsoId) || parcelado || podeRepetir);
  const ativos = [deOutro && `de ${nomeDe(deQuem)}`, emAndamento && "já começou", podeRepetir && repetir && "todo mês"].filter(Boolean);

  const resumo = previa && centavos !== null ? (
    previa.length === 1 && nParcelas === 1
      ? <>Entra na fatura que vence em <b>{dataCurta(previa[0].data)}</b></>
      : <><b>{nParcelas}x de {reais(valores[nParcelas - 1])}</b>{valores[0] !== valores[nParcelas - 1] ? ` (1ª de ${reais(valores[0])})` : ""}, total {reais(total)}. {emAndamento ? `Faltam ${previa.length}, d` : "D"}e {dataCurta(previa[0].data)} a {dataCurta(previa[previa.length - 1].data)}.</>
  ) : tipo === "saida" && como === "pendente" ? <>Fica em “A pagar”. Só desconta quando você tocar em Paguei.</> : null;

  const titulo = doFixo && !editando ? inicial.descricao : noCartaoDeOutro && !editando ? `Compra no ${cartao ? nomeEmprestado(cartao, nomeDe(inicial.dono)) : "cartão"}`
    : ehParcela ? `Parcela ${inicial.parcela} de ${inicial.parcelas}` : editando ? "Editar" : "Adicionar";

  return (
    <>
      <Folha titulo={titulo} topo={topo} fechar={fechar} salvar={enviar} resumo={resumo} textoSalvar={centavos !== null ? `Salvar ${reais(parcelado ? total : centavos)}` : "Salvar"}
        textoApagar={ehParcela ? "Apagar a compra toda" : "Apagar"}
        apagar={editando ? async () => {
          if (ehParcela && inicial.compraId) await repo.apagarCompra(inicial.compraId);
          else await repo.apagar(inicial.id!);
          fechar();
          avisar("Apagado");
          mudou();
        } : undefined}>
        {!topo && !ehParcela && !noCartaoDeOutro && !doFixo && <Segmento rotulo="Tipo" valor={tipo} mudar={trocarTipo} opcoes={[["saida", "Gastei"], ["entrada", "Recebi"]]} />}
        <CampoValor foco={!editando} rotulo={parcelado ? (valorE === "total" ? "Valor total da compra" : "Valor de cada parcela") : "Quanto?"} valor={valor} mudar={setValor} />
        <Campo rotulo="O que foi?"><input value={descricao} onChange={(e) => escrever(e.target.value)} maxLength={80} placeholder={tipo === "entrada" ? "Ex.: Salário" : "Ex.: Mercado"} /></Campo>

        {!ehParcela && !noCartaoDeOutro && (
          <div className="campo">
            <span>{tipo === "saida" ? "Como pagou?" : "Como recebeu?"}</span>
            {tipo === "saida"
              ? <Fichas rotulo="Como pagou" valor={como} mudar={escolherComo} opcoes={[["dinheiro", "Pix ou dinheiro"], ["debito", "Débito"], ["credito", "Crédito"], ["beneficio", "VR/VA"], ["pendente", "Ainda não paguei"]]} />
              : <Segmento rotulo="Como recebeu" valor={como} mudar={escolherComo} opcoes={[["dinheiro", "Dinheiro ou Pix"], ["beneficio", "VR/VA"]]} />}
          </div>
        )}
        {comCartao && !ehParcela && !noCartaoDeOutro && (
          <div className="campo">
            <span>Qual cartão?</span>
            <div className="fichas" role="group" aria-label="Qual cartão">
              {cartaoRemovido && <button type="button" aria-pressed="true">Cartão removido</button>}
              {opcoesCartao.map((c) => (
                <button key={c.id} type="button" aria-pressed={cartaoId === c.id} onClick={() => { mexeu.current.como = true; escolherCartao(c.id); }}>
                  <span className="ponto-cor" style={comCor(corBanco(c.banco))} aria-hidden="true" />{c.dono ? nomeEmprestado(c, nomeDe(c.dono)) : nomeCartao(c)}
                </button>
              ))}
              <button type="button" className="ficha-nova" onClick={() => setNovoCartao(true)}>+ Cartão</button>
            </div>
          </div>
        )}
        {(donoCartao || noCartaoDeOutro) && <p className="nota">Cartão emprestado. {nomeDe(donoCartao ?? inicial.dono)} também vê esta compra, e ela fica na sua lista “A pagar” até o acerto.</p>}

        {credito && (
          <div className="campo">
            <span>Em quantas vezes?</span>
            <div className="fichas" role="group" aria-label="Parcelas">
              {PARCELAS.map((n) => <button key={n} type="button" aria-pressed={!outraParcela && nParcelas === Number(n)} onClick={() => { setOutraParcela(false); setParcelas(n); }}>{n === "1" ? "À vista" : `${n}x`}</button>)}
              <button type="button" aria-pressed={outraParcela} onClick={() => setOutraParcela(true)}>Outra</button>
            </div>
            {outraParcela && <input aria-label="Número de parcelas" inputMode="numeric" value={parcelas} onChange={(e) => setParcelas(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="Até 48" />}
            {parseInt(parcelas, 10) > 48 && <span className="nota alerta">O máximo é 48 vezes.</span>}
          </div>
        )}
        {parcelado && <Segmento rotulo="O valor digitado é" valor={valorE} mudar={setValorE} opcoes={[["total", "É o valor total"], ["parcela", "É de cada parcela"]]} />}

        {perguntaFatura && (
          <div className="campo">
            <span>A fatura já foi paga?</span>
            <Segmento rotulo="Fatura paga" valor={faturaPaga ? "sim" : "nao"} mudar={(v) => setFaturaPaga(v === "sim")} opcoes={[["nao", "Ainda vou pagar"], ["sim", "Já paguei"]]} />
          </div>
        )}
        <div className="campo">
          <span>Categoria</span>
          <div className="categorias" role="group" aria-label="Categoria">
            {visiveis.map((c) => (
              <button key={c} type="button" aria-pressed={categoria === c} onClick={() => { mexeu.current.categoria = true; setCategoria(c); }}><DesenhoCategoria categoria={c} />{c}</button>
            ))}
            {tipo === "saida" && !maisCategorias && <button type="button" onClick={() => setMaisCategorias(true)}><span className="reticencias" aria-hidden="true">···</span>Mais</button>}
          </div>
        </div>
        {tipo === "saida" && categoria === "Cartão" && como !== "credito" && (
          <p className="nota alerta">Vai pagar uma fatura? Não lance aqui: abra a fatura em “A pagar” e toque em Paguei, senão o gasto conta duas vezes. Use “Cartão” só para anuidade, juros ou tarifa.</p>
        )}

        {!emAndamento && !ehParcela && !cartaoRemovido && (
          <div className="campo">
            <span>{comCartao ? "Quando comprou?" : tipo === "saida" && como === "pendente" ? "Vence quando?" : "Quando?"}</span>
            <Fichas rotulo="Data" valor={outraData ? "outra" : data === hojeISO() ? "hoje" : "ontem"} opcoes={[["hoje", "Hoje"], ["ontem", "Ontem"], ["outra", "Outro dia"]]}
              mudar={(v) => { setOutraData(v === "outra"); if (v !== "outra") setData(v === "hoje" ? hojeISO() : ontem()); }} />
            {outraData && <input type="date" aria-label="Data" value={data} onChange={(e) => setData(e.target.value)} />}
          </div>
        )}

        {mostrarCasa && (
          <div className="campo">
            <span>Contar como sua ajuda para a Casa?</span>
            <Segmento rotulo="Também na Casa" valor={paraCasa} mudar={setParaCasa} opcoes={[["enviado", "Mandei para a Casa"], ["pago_direto", "Paguei uma conta"], ["nao", "Não contar"]]} />
          </div>
        )}

        {temMais && (
          <details className="mais-opcoes">
            <summary>Mais opções{ativos.length > 0 && <span> · {ativos.join(", ")}</span>}</summary>
            {comCartao && !donoCartao && !noCartaoDeOutro && !inicial.reembolsoId && (
              <Campo rotulo="De quem é a compra?">
                <select value={deQuem} onChange={(e) => setDeQuem(e.target.value)}>
                  <option value="">Minha</option>
                  {familia.filter((p) => p.id !== eu.id).map((p) => <option key={p.id} value={p.id}>De {p.nome} (vai me pagar)</option>)}
                </select>
              </Campo>
            )}
            {parcelado && <Marcar marcado={jaComecou} mudar={setJaComecou}>Já paguei algumas parcelas</Marcar>}
            {emAndamento && (
              <div className="duas">
                <Campo rotulo="Parcela de agora"><input inputMode="numeric" value={parcelaAtual} onChange={(e) => setParcelaAtual(e.target.value.replace(/\D/g, "").slice(0, 2))} /></Campo>
                <Campo rotulo="Fatura dela"><input type="month" value={mesFatura} onChange={(e) => setMesFatura(e.target.value)} /></Campo>
              </div>
            )}
            {emAndamento && nAtual > 1 && <p className="nota">{plural(nAtual - 1, "parcela anterior não entra", "parcelas anteriores não entram")}.</p>}
            {podeRepetir && <Marcar marcado={repetir} mudar={setRepetir}>Repetir todo mês (salário, aluguel, assinatura)</Marcar>}
          </details>
        )}
        {ehParcela && <p className="nota">Muda só esta parcela. Apagar remove todas as parcelas da compra, até as já pagas.</p>}
      </Folha>
      {novoCartao && <FormCartao fechar={() => setNovoCartao(false)} pronto={async (banco) => {
        setNovoCartao(false);
        const novos = await repo.cartoes();
        const c = novos.filter((x) => x.banco === banco && !meus.some((m) => m.id === x.id) && (como === "credito" ? x.temCredito : x.temDebito))[0];
        mudou();
        if (c) { setCartaoCru(c.id); setDeQuem(c.usadoPor && c.usadoPor !== eu.id ? c.usadoPor : ""); }
      }} />}
    </>
  );
}

export function ontem() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return hojeISO(d);
}
