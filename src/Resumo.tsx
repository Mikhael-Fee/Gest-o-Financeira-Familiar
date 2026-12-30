import { useEffect, useMemo, useState } from "react";
import { estaPago, hojeISO, mesDe, nomeMes, resumir, somarMes, type Lancamento } from "./lancamentos";
import { reais } from "./dinheiro";
import type { Despesa } from "./casa";
import { compromissos, gastosPorCategoria } from "./resumo";
import { situacaoLimites, type Limites } from "./fixos";
import { nomeCartao } from "./cartoes";
import { FormLimites } from "./Fixos";
import { Colunas } from "./Colunas";
import { Folha, Segmento } from "./Folha";
import { IconeBanco, IconeCategoria, IconeDespesa } from "./icones";
import { Linha, LinhaLancamento, Painel, Recolhido } from "./Linha";
import { useApp } from "./contexto";
import { dataCurta, mesSo, msgErro, plural } from "./texto";

const ENTROU = "var(--g-entrou)";
const SAIU = "var(--g-saiu)";

/** Para onde foi o dinheiro: cada quadro responde uma pergunta. */
export function Resumo() {
  const { repo, casa, cartoes, mes, setMes, versao, mudou, avisar, abrirDetalhe } = useApp();
  const [lista, setLista] = useState<Lancamento[] | null>(null);
  const [contasCasa, setContasCasa] = useState<Despesa[]>([]);
  const [limites, setLimites] = useState<Limites>({});
  const [erro, setErro] = useState("");
  const [editandoLimites, setEditandoLimites] = useState(false);
  const [todas, setTodas] = useState(false);
  const [categoria, setCategoria] = useState<string | null>(null);
  const [visao, setVisao] = useState<"fluxo" | "sobra">("fluxo");
  const atual = mesDe(hojeISO());
  // Os 6 meses do gráfico só andam quando o mês escolhido sai deles.
  const [fim, setFim] = useState(mes);
  useEffect(() => { if (mes > fim || mes < somarMes(fim, -5)) setFim(mes); }, [mes, fim]);
  const inicio = somarMes(fim, -5);

  useEffect(() => {
    let v = true;
    const de = [somarMes(inicio, -1), atual].sort()[0];
    const ate = [fim, somarMes(atual, 6)].sort()[1];
    Promise.all([repo.listarIntervalo(de, ate), repo.limites(), casa.carregar(mes).catch(() => null)]).then(([l, lim, c]) => {
      if (!v) return;
      setLista(l); setLimites(lim); setErro("");
      setContasCasa(c ? [...(c.atrasadas ?? []), ...c.despesas].filter((d) => d.status === "a_pagar") : []);
    }).catch((e) => v && setErro(msgErro(e)));
    return () => { v = false; };
  }, [repo, casa, mes, inicio, fim, atual, versao]);

  const d = useMemo(() => {
    const l = lista ?? [];
    const antes = somarMes(mes, -1);
    const soma = (m: string) => gastosPorCategoria(l, m).reduce((s, f) => s + f.valor, 0);
    const meses = Array.from({ length: 6 }, (_, i) => somarMes(inicio, i));
    return { r: resumir(l, mes), categorias: gastosPorCategoria(l, mes), gasto: soma(mes), gastoAntes: soma(antes), meses, porMes: meses.map((m) => resumir(l, m)), futuro: compromissos(l.filter((x) => !estaPago(x)), atual) };
  }, [lista, mes, inicio, atual]);

  if (erro) return <div className="painel"><p className="erro" role="alert">{erro}</p><button className="btn tom" onClick={mudou}>Tentar de novo</button></div>;
  if (!lista) return <p className="nota">Carregando…</p>;

  const { r, categorias, gasto, gastoAntes, meses, porMes, futuro } = d;
  const limitesDoMes = situacaoLimites(limites, categorias);
  const maxFluxo = Math.max(1, r.entrou, r.saiu);
  const maxCat = Math.max(1, ...categorias.map((c) => Math.max(c.valor, limites[c.categoria] ?? 0)));
  const mostradas = todas ? categorias : categorias.slice(0, 5);
  const totalFuturo = futuro.reduce((s, c) => s + c.valor, 0);
  const fechado = mes < atual;
  const variacao = fechado && gastoAntes ? Math.round(((gasto - gastoAntes) / gastoAntes) * 100) : null;
  const iMes = Math.max(0, meses.indexOf(mes));
  const semLimiteUsado = limitesDoMes.filter((s) => s.gasto === 0);
  const detalhe = categoria ? lista.filter((l) => l.tipo === "saida" && l.meio === "dinheiro" && !l.deQuem && l.categoria === categoria && mesDe(l.data) === mes).sort((a, b) => b.valor - a.valor) : [];

  return (
    <>
      <Painel titulo={r.sobra < 0 ? `Faltaram ${reais(-r.sobra)} em ${mesSo(mes)}` : `Sobraram ${reais(r.sobra)} em ${mesSo(mes)}`}>
        <ul className="barras">
          <Barra nome="Entrou" valor={r.entrou} max={maxFluxo} cor={ENTROU} />
          <Barra nome="Paguei" valor={r.saiu} max={maxFluxo} cor={SAIU} />
        </ul>
        {r.aPagar > 0 && <p className="nota">Ainda há {reais(r.aPagar)} de {mesSo(mes)} para pagar.</p>}
      </Painel>

      <Painel titulo={categorias.length ? `O maior gasto foi ${categorias[0].categoria}` : "Para onde foi"} lado={<button className="btn tom" onClick={() => setEditandoLimites(true)}>Limites</button>}>
        <p className="nota">{gasto === 0 ? `Nenhum gasto em ${mesSo(mes)}.` : <>Total de <b>{reais(gasto)}</b>, contando o que falta pagar.{" "}
          {variacao !== null ? (variacao === 0 ? `Quase igual a ${mesSo(somarMes(mes, -1))}.` : `${Math.abs(variacao)}% ${variacao > 0 ? "a mais" : "a menos"} que ${mesSo(somarMes(mes, -1))}.`)
            : !fechado && gastoAntes ? `Em ${mesSo(somarMes(mes, -1))} inteiro foram ${reais(gastoAntes)}.` : ""}</>}</p>
        <ul className="barras">
          {mostradas.map((c) => {
            const lim = limitesDoMes.find((s) => s.categoria === c.categoria);
            return (
              <li key={c.categoria}>
                <button className="barra-botao" onClick={() => setCategoria(c.categoria)} aria-label={`${c.categoria}: ${reais(c.valor)}. Ver compras`}>
                  <span className="barra-topo"><span>{c.categoria}</span><b>{reais(c.valor)}</b></span>
                  <span className="trilho" aria-hidden="true"><i style={{ width: `${(c.valor / maxCat) * 100}%`, background: SAIU }} />{lim && <span className="traco" style={{ left: `${(lim.limite / maxCat) * 100}%` }} />}</span>
                  {lim && <span className={`nota ${lim.estado}`}>{lim.estado === "passou" ? `Passou ${reais(lim.gasto - lim.limite)} do limite de ${reais(lim.limite)}` : `${lim.estado === "perto" ? "Perto do limite, s" : "S"}obram ${reais(lim.limite - lim.gasto)} de ${reais(lim.limite)}`}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {categorias.length > 5 && <button className="link" onClick={() => setTodas(!todas)}>{todas ? "Mostrar menos" : `Ver todas (${categorias.length})`}</button>}
        {mostradas.some((c) => limites[c.categoria]) && <p className="nota legenda"><span className="traco-legenda" aria-hidden="true" />O traço é o limite que você definiu.</p>}
        {semLimiteUsado.length > 0 && <p className="nota">Sem gastos e com limite: {semLimiteUsado.map((s) => s.categoria).join(", ")}.</p>}
      </Painel>

      <Painel titulo="Últimos 6 meses">
        <Segmento rotulo="O que ver" valor={visao} mudar={setVisao} opcoes={[["fluxo", "Entrou e saiu"], ["sobra", "Sobra"]]} />
        <p className="leitura" aria-live="polite"><b>{nomeMes(mes)}</b> {visao === "fluxo" ? `entrou ${reais(porMes[iMes].entrou)}, saiu ${reais(porMes[iMes].saiu)}` : porMes[iMes].sobra < 0 ? `faltaram ${reais(-porMes[iMes].sobra)}` : `sobraram ${reais(porMes[iMes].sobra)}`}</p>
        <Colunas meses={meses} destacar={mes} aoTocar={setMes} rotulo={visao === "fluxo" ? "Entrou e saiu por mês" : "Sobra por mês"}
          series={visao === "fluxo" ? [{ nome: "Entrou", cor: ENTROU, valores: porMes.map((p) => p.entrou) }, { nome: "Saiu", cor: SAIU, valores: porMes.map((p) => p.saiu) }] : [{ nome: "Sobra", cor: "var(--accent)", valores: porMes.map((p) => p.sobra) }]} />
        <details className="mais-opcoes"><summary>Ver em números</summary>
          <table className="tabela"><thead><tr><th>Mês</th><th>Entrou</th><th>Saiu</th><th>Sobra</th></tr></thead>
            <tbody>{meses.map((m, i) => <tr key={m}><th>{mesSo(m)}</th><td>{reais(porMes[i].entrou)}</td><td>{reais(porMes[i].saiu)}</td><td>{reais(porMes[i].sobra)}</td></tr>)}</tbody></table>
        </details>
      </Painel>

      <Painel titulo={totalFuturo ? `${reais(totalFuturo)} já marcados no cartão` : "Próximas faturas"}>
        {totalFuturo === 0 ? <p className="nota">Nenhuma compra marcada para os próximos 6 meses.</p> : <Futuro futuro={futuro} inicial={futuro.find((f) => f.valor > 0)!.mes} />}
      </Painel>

      {cartoes.some((c) => c.temCredito) && (
        <Recolhido titulo={`Cartões em ${mesSo(mes)}`} lado={reais(r.noCredito + lista.filter((l) => l.pagamento === "credito" && !estaPago(l) && mesDe(l.data) === mes).reduce((s, l) => s + l.valor, 0))}>
          <ul className="lista">
            {cartoes.filter((c) => c.temCredito).map((c) => <Linha key={c.id} icone={<IconeBanco banco={c.banco} />} titulo={nomeCartao(c)} detalhe={`Vence dia ${c.diaVencimento}`} abrir={() => abrirDetalhe({ tipo: "cartao", id: c.id })}
              valor={reais(lista.filter((l) => l.cartaoId === c.id && l.pagamento === "credito" && mesDe(l.data) === mes).reduce((s, l) => s + l.valor, 0))} />)}
          </ul>
        </Recolhido>
      )}
      {(r.beneficioRecebido > 0 || r.beneficioGasto > 0) && (
        <Recolhido titulo="VR/VA" lado={`sobrou ${reais(r.beneficioSobra)}`}>
          <dl className="contas"><dt>Recebi</dt><dd>{reais(r.beneficioRecebido)}</dd><dt>Usei ou mandei</dt><dd>−{reais(r.beneficioGasto)}</dd><dt className="soma">Sobrou</dt><dd className="soma">{reais(r.beneficioSobra)}</dd></dl>
        </Recolhido>
      )}
      {contasCasa.length > 0 && (
        <Recolhido titulo="Contas da Casa a pagar" lado={plural(contasCasa.length, "conta", "contas")}>
          <ul className="lista">{contasCasa.map((c) => <Linha key={c.id} icone={<IconeDespesa descricao={c.descricao} />} titulo={c.descricao} detalhe={`Vence ${dataCurta(c.data)}`} valor={<>{reais(c.valor)}{c.meio === "beneficio" && <small> VR/VA</small>}</>} />)}</ul>
        </Recolhido>
      )}

      {categoria && (
        <Folha titulo={`${categoria} em ${mesSo(mes)}`} fechar={() => setCategoria(null)} soLer>
          <p className="nota"><b>{reais(detalhe.reduce((s, l) => s + l.valor, 0))}</b> em {plural(detalhe.length, "gasto", "gastos")}, do maior para o menor.</p>
          <ul className="lista" onClick={() => setCategoria(null)}>{detalhe.map((l) => <LinhaLancamento key={l.id} l={l} />)}</ul>
        </Folha>
      )}
      {editandoLimites && <FormLimites inicial={limites} fechar={() => setEditandoLimites(false)} salvar={async (m) => { for (const [c, v] of Object.entries(m)) await repo.salvarLimite(c, v); setEditandoLimites(false); avisar("Limites salvos"); mudou(); }} />}
    </>
  );
}

function Barra({ nome, valor, max, cor }: { nome: string; valor: number; max: number; cor: string }) {
  return <li><span className="barra-topo"><span className="com-ponto"><span className="ponto-cor" style={{ background: cor }} aria-hidden="true" />{nome}</span><b>{reais(valor)}</b></span><span className="trilho" aria-hidden="true"><i style={{ width: `${(valor / max) * 100}%`, background: cor }} /></span></li>;
}

function Futuro({ futuro, inicial }: { futuro: ReturnType<typeof compromissos>; inicial: string }) {
  const { cartoes, nomeDe } = useApp();
  const [m, setM] = useState(inicial);
  const f = futuro.find((x) => x.mes === m) ?? futuro[0];
  const itens = [...f.itens].sort((a, b) => b.valor - a.valor);
  return (
    <>
      <Colunas meses={futuro.map((x) => x.mes)} destacar={f.mes} aoTocar={setM} rotulo="Compras no cartão já marcadas, por mês" series={[{ nome: "Fatura", cor: "var(--accent)", valores: futuro.map((x) => x.valor) }]} />
      <p className="sub-titulo">{nomeMes(f.mes)}</p>
      {itens.length === 0 && <p className="nota">Nada marcado.</p>}
      <ul className="lista">{itens.map((l) => <Linha key={l.id} icone={<IconeCategoria l={l} />} titulo={l.descricao} detalhe={[cartoes.find((c) => c.id === l.cartaoId)?.banco, l.parcelas && l.parcelas > 1 && `${l.parcela}/${l.parcelas}`, l.deQuem && `de ${nomeDe(l.deQuem)}`].filter(Boolean).join(" · ")} valor={reais(l.valor)} />)}</ul>
    </>
  );
}
