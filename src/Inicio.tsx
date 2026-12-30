import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, ChevronRight, House, Search, TriangleAlert } from "lucide-react";
import { hojeISO, mesDe, resumir, type Lancamento } from "./lancamentos";
import { reais } from "./dinheiro";
import { lancamentoDoFixo, pendentesDoMes, saldoAcumulado, situacaoLimites, valorSugerido, type HistoricoFixos, type Limites, type Recorrente } from "./fixos";
import { gastosPorCategoria } from "./resumo";
import { resumirCasa, type DadosCasa } from "./casa";
import { nomeCartao, nomeEmprestado } from "./cartoes";
import { listarAPagar, listarAReceber, totalAPagar, type APagar } from "./pendencias";
import { Folha } from "./Folha";
import { IconeBanco, IconeCategoria, Inicial, Ladrilho } from "./icones";
import { Linha, LinhaLancamento, Painel } from "./Linha";
import { useApp } from "./contexto";
import { dataCurta, mesSo, msgErro, plural } from "./texto";

type Dados = {
  tudo: Lancamento[]; doMes: Lancamento[]; aReceber: Lancamento[]; devo: (Lancamento & { dono: string })[];
  fixos: Recorrente[]; lancados: string[]; historico: HistoricoFixos; limites: Limites; saldo: { mes: string; valor: number } | null; casa: DadosCasa | null;
};
const VISIVEIS = 4;

export function Inicio() {
  const app = useApp();
  const { repo, casa, transf, transferencias, perfil, familia, gerencia, nomeDe, mes, versao, mudou, avisar, cartoes, queUso, ir, abrirDetalhe, setMes, lancar } = app;
  const [d, setD] = useState<Dados | null>(null);
  const [erro, setErro] = useState("");
  const [comoFoi, setComoFoi] = useState(false);
  const [todas, setTodas] = useState(false);
  const [todosLanc, setTodosLanc] = useState(false);
  const [divida, setDivida] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const hoje = hojeISO();
  const atual = mesDe(hoje);

  const carregar = useCallback(async (vivo: () => boolean) => {
    try {
      const [tudo, doMes, aReceber, devo, fixos, lancados, limites, historico, saldo, dadosCasa] = await Promise.all([
        // Desde sempre: uma conta atrasada antiga não pode sumir, mesmo com saldo inicial mais recente.
        repo.listarIntervalo("2000-01", mes), repo.listar(mes), repo.aReceber(), repo.devo(), repo.recorrentes(), repo.fixosLancados(mes), repo.limites(), repo.historicoFixos(), repo.saldoInicial(),
        casa.carregar(mes).catch(() => null),
      ]);
      if (vivo()) { setD({ tudo, doMes, aReceber, devo, fixos, lancados, limites, historico, saldo, casa: dadosCasa }); setErro(""); }
    } catch (e) {
      if (vivo()) setErro(msgErro(e));
    }
  }, [repo, casa, mes]);
  useEffect(() => { let v = true; void carregar(() => v); return () => { v = false; }; }, [carregar, versao]);
  useEffect(() => { setTodas(false); setTodosLanc(false); setD(null); }, [mes]);

  const r = useMemo(() => resumir(d?.tudo ?? [], mes), [d, mes]);
  if (erro) return <div className="painel"><p className="erro" role="alert">{erro}</p><p className="nota">Se o app ficou alguns dias sem uso, o banco de dados pode estar pausado.</p><button className="btn tom" onClick={mudou}>Tentar de novo</button></div>;
  if (!d) return <p className="nota">Carregando…</p>;

  const pendentes = pendentesDoMes(d.fixos, d.lancados, mes, atual);
  const aPagar = listarAPagar(d.tudo, d.devo, pendentes, d.historico, mes);
  const total = totalAPagar(aPagar);
  const receber = listarAReceber(d.aReceber, mes);
  const entradasFixas = pendentes.filter((f) => f.tipo === "entrada");
  const paraConfirmar = (transferencias ?? []).filter((t) => t.para === perfil.id && t.status === "enviado");
  const esperando = (transferencias ?? []).filter((t) => t.criadoPor === perfil.id && t.para !== perfil.id && t.status === "enviado");
  const temVr = r.beneficioRecebido > 0 || r.beneficioGasto > 0;
  const alertas = situacaoLimites(d.limites, gastosPorCategoria(d.tudo, mes)).filter((x) => x.estado !== "ok");
  const rc = d.casa ? resumirCasa(d.casa, familia, mes) : null;
  const minhaAjuda = rc?.porFilho.find((f) => f.perfil.id === perfil.id);
  const contasCasa = d.casa ? [...(d.casa.atrasadas ?? []), ...d.casa.despesas].filter((x) => x.status === "a_pagar").length : 0;

  const fazer = async (acao: () => Promise<void>, texto: string, desfazer?: () => Promise<void>) => {
    if (ocupado) return;
    setOcupado(true);
    try { await acao(); avisar(texto, desfazer); } catch (e) { avisar(msgErro(e)); }
    setOcupado(false);
    mudou();
  };

  // Fixos que precisam de uma pergunta antes: ajuda para a Casa (filhos) ou cartão que não existe mais.
  const cartaoDoFixo = (f: Recorrente) => cartoes.find((c) => c.id === f.cartaoId);
  const precisaAbrir = (f: Recorrente) => (!gerencia && f.tipo === "saida" && f.categoria === "Casa") || (f.pagamento !== null && f.pagamento !== undefined && !cartaoDoFixo(f));
  const doFixo = (f: Recorrente) => lancamentoDoFixo(f, mes, cartaoDoFixo(f), valorSugerido(f, d.historico, mes).valor);
  const abrirFixo = (f: Recorrente, pago = false) => lancar({ modo: "lancamento", inicial: { ...doFixo(f), ...(pago && f.pagamento !== "credito" ? { pago } : {}) }, solto: true });
  const lancarFixo = (f: Recorrente) => (precisaAbrir(f) ? abrirFixo(f, true)
    : void fazer(() => repo.salvar({ ...doFixo(f), pago: f.pagamento !== "credito" }), f.pagamento === "credito" ? `${f.descricao} entrou na fatura` : f.tipo === "entrada" ? `${f.descricao} entrou` : `${f.descricao}: pago`));
  // De uma vez só vão as saídas, e para "A pagar": pagar e receber é sempre a pessoa que marca.
  const diretos = pendentes.filter((f) => f.tipo === "saida" && !precisaAbrir(f));

  const pagar = (g: APagar, nome: string) => {
    const ids = g.itens.map((x) => x.id);
    void fazer(() => repo.marcarPago(ids, true), `${nome}: pago`, () => repo.marcarPago(ids, false));
  };

  const linhaAPagar = (g: APagar) => {
    const venceu = g.tipo !== "fixo" && g.data < hoje;
    const quando = venceu ? `Atrasada, era ${dataCurta(g.data)}` : `Vence ${dataCurta(g.data)}`;
    const valor = <>{reais(g.total)}{g.meio === "beneficio" && <small> VR/VA</small>}</>;
    if (g.tipo === "fatura") {
      const c = cartoes.find((x) => x.id === g.cartaoId);
      return <Linha key={g.chave} icone={<IconeBanco banco={c?.banco ?? "Cartão"} />} titulo={`Fatura ${c ? nomeCartao(c) : "do cartão"}`} detalhe={quando} alerta={venceu} valor={valor}
        abrir={c ? () => { setMes(mesDe(g.data)); abrirDetalhe({ tipo: "cartao", id: c.id }); } : undefined} acao={<button className="btn tom" disabled={ocupado} onClick={() => pagar(g, "Fatura")}>Paguei</button>} />;
    }
    if (g.tipo === "divida")
      return <Linha key={g.chave} icone={<Inicial nome={nomeDe(g.pessoa)} />} titulo={`Para ${nomeDe(g.pessoa)}`} detalhe={`${plural(g.itens.length, "compra", "compras")} no cartão`} valor={valor}
        abrir={() => setDivida(g.pessoa!)} acao={<button className="btn tom" onClick={() => lancar({ modo: "acerto", tipo: "paguei", pessoa: g.pessoa! })}>Paguei</button>} />;
    if (g.tipo === "fixo") {
      const f = g.fixo!;
      return <Linha key={g.chave} icone={<IconeCategoria l={f} />} titulo={f.descricao} detalhe={`Todo dia ${f.dia}${f.pagamento === "credito" ? `, ${cartaoDoFixo(f)?.banco ?? "crédito"}` : ""}`} valor={valor} tom="apagado"
        abrir={() => abrirFixo(f)} acao={<button className="btn tom" disabled={ocupado} onClick={() => lancarFixo(f)}>{f.pagamento === "credito" ? "Lançar" : "Paguei"}</button>} />;
    }
    const l = g.itens[0];
    return <Linha key={g.chave} icone={<IconeCategoria l={l} />} titulo={l.descricao} detalhe={quando} alerta={venceu} valor={valor}
      abrir={() => lancar({ modo: "lancamento", inicial: l, solto: true })} acao={<button className="btn tom" disabled={ocupado} onClick={() => pagar(g, l.descricao)}>Paguei</button>} />;
  };

  const devidas = aPagar.filter((g) => g.tipo !== "fixo");
  const previstas = aPagar.filter((g) => g.tipo === "fixo");
  const mostradas = todas ? devidas : devidas.slice(0, VISIVEIS);
  const temReceber = receber.length + entradasFixas.length + paraConfirmar.length > 0;
  const lista = todosLanc ? d.doMes : d.doMes.slice(0, 5);
  const itensDivida = d.devo.filter((l) => l.dono === divida && mesDe(l.data) <= mes);

  return (
    <>
      <button className="destaque" onClick={() => setComoFoi(true)} aria-label={`${r.sobra < 0 ? "Faltou" : "Sobra"} em ${mesSo(mes)}: ${reais(r.sobra)}. Ver como foi calculado`}>
        <span className="destaque-topo">{r.sobra < 0 ? `Faltou em ${mesSo(mes)}` : `Sobra de ${mesSo(mes)}`}<ChevronRight aria-hidden="true" /></span>
        <span className="saldo">{reais(r.sobra)}</span>
        <span className="destaque-pe">
          <span><small>A pagar</small><b>{reais(total)}</b></span>
          {temVr && <span className="vr"><small>VR/VA</small><b>{reais(r.beneficioSobra)}</b></span>}
        </span>
        {total > 0 && <small className="destaque-nota">{r.sobra - total < 0 ? `Se pagar tudo, faltam ${reais(total - r.sobra)}` : `Se pagar tudo, sobram ${reais(r.sobra - total)}`}</small>}
      </button>

      <div className="atalhos">
        <button className="btn tom" onClick={() => lancar({ modo: "transferir", solto: true })}><ArrowLeftRight aria-hidden="true" />Transferir</button>
        <button className="btn tom" onClick={() => abrirDetalhe({ tipo: "busca" })}><Search aria-hidden="true" />Buscar</button>
      </div>

      {alertas.length > 0 && (
        <button className="faixa" onClick={() => ir("resumo")}>
          <TriangleAlert aria-hidden="true" />
          <span>{alertas[0].estado === "passou" ? `${alertas[0].categoria} passou ${reais(alertas[0].gasto - alertas[0].limite)} do limite` : `${alertas[0].categoria} está perto do limite`}{alertas.length > 1 ? ` e mais ${alertas.length - 1}` : ""}</span>
          <ChevronRight aria-hidden="true" />
        </button>
      )}

      {(devidas.length > 0 || previstas.length > 0) && (
        <Painel titulo="A pagar" lado={total > 0 && <b className="valor">{reais(total)}</b>}>
          <ul className="lista">{mostradas.map(linhaAPagar)}</ul>
          {devidas.length > VISIVEIS && <button className="link" onClick={() => setTodas(!todas)}>{todas ? "Mostrar menos" : `Ver todas (${devidas.length})`}</button>}
          {previstas.length > 0 && (
            <>
              <p className="sub-titulo">Todo mês, ainda não lançadas</p>
              <ul className="lista">{previstas.map(linhaAPagar)}</ul>
            </>
          )}
        </Painel>
      )}

      {temReceber && (
        <Painel titulo="A receber">
          <ul className="lista">
            {paraConfirmar.map((t) => (
              <Linha key={t.id} icone={t.de ? <Inicial nome={nomeDe(t.de)} /> : <Ladrilho cor="var(--c-azul)"><House /></Ladrilho>} titulo={t.de ? `${nomeDe(t.de)} mandou` : "Da Casa"}
                detalhe={`${t.descricao ?? "Transferência"}, ${dataCurta(t.data)}`} valor={<>{reais(t.valor)}{t.meio === "beneficio" && <small> VR/VA</small>}</>}
                acao={<button className="btn tom" disabled={ocupado} onClick={() => void fazer(() => transf.receber(t.id, t.data), `${reais(t.valor)} entrou em ${mesSo(mesDe(t.data))}`)}>Recebi</button>} />
            ))}
            {receber.map((g) => (
              <Linha key={g.pessoa} icone={<Inicial nome={nomeDe(g.pessoa)} />} titulo={`De ${nomeDe(g.pessoa)}`}
                detalhe={g.avisado ? `Disse que pagou ${reais(g.avisado)}` : `${plural(g.itens.length, "compra", "compras")} no seu cartão`} valor={reais(g.total)}
                abrir={() => lancar({ modo: "acerto", tipo: "recebi", pessoa: g.pessoa })}
                acao={<button className="btn tom" onClick={() => lancar({ modo: "acerto", tipo: "recebi", pessoa: g.pessoa })}>{g.avisado ? "Confirmar" : "Recebi"}</button>} />
            ))}
            {entradasFixas.map((f) => {
              const s = valorSugerido(f, d.historico, mes);
              return <Linha key={f.id} icone={<IconeCategoria l={f} />} titulo={f.descricao} detalhe={`Todo dia ${f.dia}${s.media ? ", média" : ""}`} valor={<>{reais(s.valor)}{f.meio === "beneficio" && <small> VR/VA</small>}</>}
                abrir={() => abrirFixo(f)} acao={<button className="btn tom" disabled={ocupado} onClick={() => lancarFixo(f)}>Recebi</button>} />;
            })}
          </ul>
        </Painel>
      )}
      {diretos.length > 1 && (
        <button className="link centro" disabled={ocupado} onClick={() => void fazer(async () => { for (const f of diretos) await repo.salvar(doFixo(f)); }, `${diretos.length} contas lançadas. Falta marcar o que foi pago`)}>Lançar as {diretos.length} contas de todo mês em “A pagar”</button>
      )}

      {esperando.length > 0 && (
        <Painel titulo="Esperando confirmação">
          <ul className="lista">
            {esperando.map((t) => (
              <Linha key={t.id} icone={<Inicial nome={nomeDe(t.para)} />} titulo={`Para ${nomeDe(t.para)}`} detalhe={`${t.descricao ?? "Transferência"}${t.de ? "" : ", da Casa"}, ${dataCurta(t.data)}`} valor={reais(t.valor)}
                acao={<button className="btn tom" disabled={ocupado} onClick={() => void fazer(() => transf.cancelar(t.id), "Transferência cancelada")}>Cancelar</button>} />
            ))}
          </ul>
        </Painel>
      )}

      {!gerencia && minhaAjuda && (
        <Painel titulo="Sua ajuda para a Casa">
          <button className="item" onClick={() => ir("casa")}>
            <Ladrilho cor="var(--c-azul)"><House /></Ladrilho>
            <span className="texto">
              <b>{minhaAjuda.faltaDinheiro + minhaAjuda.faltaBeneficio > 0
                ? `Falta ${[minhaAjuda.faltaDinheiro > 0 && reais(minhaAjuda.faltaDinheiro), minhaAjuda.faltaBeneficio > 0 && `${reais(minhaAjuda.faltaBeneficio)} de ${minhaAjuda.combinado?.beneficioNome ?? "VR/VA"}`].filter(Boolean).join(" e ")}`
                : minhaAjuda.combinado ? "Combinado do mês em dia" : "Nenhum valor combinado"}</b>
              <span>{minhaAjuda.pendentes > 0 ? `${plural(minhaAjuda.pendentes, "ajuda espera", "ajudas esperam")} confirmação` : "Ver na Casa"}</span>
            </span>
            <ChevronRight className="seta-item" aria-hidden="true" />
          </button>
        </Painel>
      )}
      {gerencia && contasCasa > 0 && rc && (
        <Painel>
          <button className="item" onClick={() => ir("casa")}>
            <Ladrilho cor="var(--c-azul)"><House /></Ladrilho>
            <span className="texto"><b>Casa: {plural(contasCasa, "conta", "contas")} a pagar</b><span>{reais(rc.aPagar)} no total</span></span>
            <ChevronRight className="seta-item" aria-hidden="true" />
          </button>
        </Painel>
      )}

      <Painel titulo={`Lançamentos de ${mesSo(mes)}`}>
        {d.doMes.length === 0 && <div className="vazio"><p>Nada lançado em {mesSo(mes)}.</p><p className="nota">Toque em Adicionar e comece pelo salário ou pelo VR/VA.</p></div>}
        <ul className="lista">{lista.map((l) => <LinhaLancamento key={l.id} l={l} />)}</ul>
        {d.doMes.length > 5 && <button className="link" onClick={() => setTodosLanc(!todosLanc)}>{todosLanc ? "Mostrar menos" : `Ver todos (${d.doMes.length})`}</button>}
      </Painel>

      {comoFoi && (
        <Folha titulo={`Como fechou ${mesSo(mes)}`} fechar={() => setComoFoi(false)} soLer>
          <dl className="contas">
            <dt>Entrou</dt><dd>{reais(r.entrou)}</dd>
            <dt>Já paguei{r.noCredito > 0 && <small>{reais(r.noCredito)} em faturas de cartão</small>}</dt><dd>−{reais(r.saiu)}</dd>
            <dt className="soma">{r.sobra < 0 ? "Faltou" : "Sobra"}</dt><dd className="soma">{reais(r.sobra)}</dd>
            <dt>Ainda a pagar</dt><dd>−{reais(total)}</dd>
            <dt className="soma">Se pagar tudo</dt><dd className="soma">{reais(r.sobra - total)}</dd>
          </dl>
          {temVr && (
            <dl className="contas vr">
              <dt>VR/VA que recebi</dt><dd>{reais(r.beneficioRecebido)}</dd>
              <dt>Usei ou mandei</dt><dd>−{reais(r.beneficioGasto)}</dd>
              <dt className="soma">Sobrou de VR/VA</dt><dd className="soma">{reais(r.beneficioSobra)}</dd>
            </dl>
          )}
          <dl className="contas">
            <dt className="soma">Saldo somado até {mesSo(mes)}<small>{d.saldo ? `Começou com ${reais(d.saldo.valor)} em ${mesSo(d.saldo.mes)} de ${d.saldo.mes.slice(0, 4)}, mais a sobra de cada mês` : "É a soma das sobras de todos os meses. Informe o saldo inicial no Menu para bater com o banco"}</small></dt>
            <dd className="soma">{reais(saldoAcumulado(d.tudo, d.saldo, mes))}</dd>
          </dl>
          <p className="nota">Só desconta o que já foi pago. VR/VA é contado separado do dinheiro.</p>
        </Folha>
      )}
      {divida && (
        <Folha titulo={`O que devo a ${nomeDe(divida)}`} fechar={() => setDivida(null)} soLer>
          <ul className="lista">
            {itensDivida.map((l) => {
              const c = queUso.find((x) => x.id === l.cartaoId);
              return <Linha key={l.id} icone={<IconeCategoria l={l} />} titulo={l.descricao} valor={reais(l.valor)}
                detalhe={`${c ? `${nomeEmprestado(c, nomeDe(c.dono))}, ` : ""}fatura ${dataCurta(l.data)}${l.parcelas && l.parcelas > 1 ? `, ${l.parcela}/${l.parcelas}` : ""}${l.pagamentoInformadoEm ? `, avisei em ${dataCurta(l.pagamentoInformadoEm)}` : ""}`}
                abrir={c ? () => { setDivida(null); lancar({ modo: "lancamento", inicial: l, solto: true }); } : undefined} />;
            })}
          </ul>
          {itensDivida.some((l) => queUso.some((c) => c.id === l.cartaoId)) && <p className="nota">Toque numa compra para corrigir.</p>}
        </Folha>
      )}
    </>
  );
}
