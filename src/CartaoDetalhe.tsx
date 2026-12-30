import { useEffect, useMemo, useState } from "react";
import { mesDe, estaPago, somarMes, type Lancamento } from "./lancamentos";
import { reais } from "./dinheiro";
import { nomeCartao, type Cartao } from "./cartoes";
import { faturasDoCartao, parcelamentosAbertos } from "./resumo";
import { situacaoFatura, vencimentoNoMes } from "./Cartoes";
import { Colunas } from "./Colunas";
import { FormCartao } from "./FormCartao";
import { corBanco, comCor } from "./cores";
import { IconeCategoria } from "./icones";
import { Linha, LinhaLancamento, Painel } from "./Linha";
import { useApp } from "./contexto";
import { dataCurta, mesCurto, mesSo, msgErro } from "./texto";

const N = 6;

/** Tudo de um cartão: a fatura do mês, as compras, as próximas faturas e as parcelas que faltam. */
export function CartaoDetalhe({ cartao }: { cartao: Cartao }) {
  const { repo, cartoes, mes, setMes, versao, perfil, nomeDe, abrirDetalhe, lancar, mudou, avisar } = useApp();
  const [lista, setLista] = useState<Lancamento[] | null>(null);
  const [erro, setErro] = useState("");
  const [editando, setEditando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  // A janela do gráfico só anda quando o mês escolhido sai dela: tocar numa coluna não embaralha as outras.
  const [inicio, setInicio] = useState(() => somarMes(mes, -2));
  useEffect(() => { if (mes < inicio || mes > somarMes(inicio, N - 1)) setInicio(somarMes(mes, -2)); }, [mes, inicio]);

  useEffect(() => {
    let vivo = true;
    // Até 5 anos à frente: parcelamentos longos (até 48x) aparecem inteiros.
    repo.listarIntervalo(inicio < mes ? inicio : mes, somarMes(mes, 60))
      .then((l) => vivo && (setLista(l.filter((x) => x.cartaoId === cartao.id)), setErro("")))
      .catch((e) => vivo && setErro(msgErro(e)));
    return () => { vivo = false; };
  }, [repo, cartao.id, inicio, mes, versao]);

  const l = useMemo(() => lista ?? [], [lista]);
  const faturas = useMemo(() => faturasDoCartao(l, cartao.id, inicio, N), [l, cartao.id, inicio]);
  const doMes = l.filter((x) => mesDe(x.data) === mes);
  const credito = doMes.filter((x) => x.pagamento === "credito");
  const debito = doMes.filter((x) => x.pagamento === "debito");
  const soma = (ls: Lancamento[]) => ls.reduce((s, x) => s + x.valor, 0);
  const situacao = situacaoFatura(credito, vencimentoNoMes(cartao, mes));
  const pessoas = [...new Set(credito.filter((x) => x.deQuem).map((x) => x.deQuem!))];
  const parcelamentos = parcelamentosAbertos(l, cartao.id, mes);

  async function pagar(pago: boolean) {
    const ids = credito.filter((x) => estaPago(x) !== pago).map((x) => x.id);
    setOcupado(true);
    try {
      await repo.marcarPago(ids, pago);
      avisar(pago ? "Fatura paga" : "Fatura voltou para “A pagar”", () => repo.marcarPago(ids, !pago));
    } catch (e) { avisar(msgErro(e)); }
    setOcupado(false);
    mudou();
  }

  return (
    <>
      {cartoes.length > 1 && (
        <div className="fichas rolar" role="group" aria-label="Trocar de cartão">
          {cartoes.map((c) => <button key={c.id} aria-pressed={c.id === cartao.id} onClick={() => abrirDetalhe({ tipo: "cartao", id: c.id })}><span className="ponto-cor" style={comCor(corBanco(c.banco))} aria-hidden="true" />{nomeCartao(c)}</button>)}
        </div>
      )}
      {erro && <p className="erro painel" role="alert">{erro}</p>}
      {!lista && !erro && <p className="nota">Carregando…</p>}

      {lista && cartao.temCredito && (
        <section className="destaque">
          <span className="destaque-topo">Fatura de {mesSo(mes)}<span className={`selo ${situacao.atrasada ? "ruim" : situacao.paga ? "ok" : ""}`}>{situacao.texto}</span></span>
          <span className="saldo">{reais(soma(credito))}</span>
          {pessoas.map((p) => <small key={p} className="destaque-nota">Inclui {reais(soma(credito.filter((x) => x.deQuem === p)))} de {nomeDe(p)}</small>)}
          {situacao.falta > 0 && <button className="btn claro" disabled={ocupado} onClick={() => void pagar(true)}>Paguei a fatura · {reais(situacao.falta)}</button>}
          {situacao.paga && <button className="link no-destaque" disabled={ocupado} onClick={() => void pagar(false)}>Marcar como não paga</button>}
        </section>
      )}

      {lista && cartao.temCredito && (
        <Painel titulo="Compras desta fatura">
          {credito.length === 0 && <p className="nota">Nenhuma compra nesta fatura.</p>}
          <ul className="lista">
            {credito.map((x) => <Linha key={x.id} icone={<IconeCategoria l={x} />} titulo={x.descricao} valor={reais(x.valor)}
              detalhe={[x.dataCompra ? `Comprou ${dataCurta(x.dataCompra)}` : x.categoria, x.parcelas && x.parcelas > 1 && `${x.parcela}/${x.parcelas}`, x.deQuem && `de ${nomeDe(x.deQuem)}`].filter(Boolean).join(" · ")}
              abrir={() => lancar({ modo: "lancamento", inicial: x, solto: true })} />)}
          </ul>
        </Painel>
      )}
      {lista && cartao.temDebito && debito.length > 0 && (
        <Painel titulo={`Débito em ${mesSo(mes)}`} lado={<b className="valor">{reais(soma(debito))}</b>}><ul className="lista">{debito.map((x) => <LinhaLancamento key={x.id} l={x} />)}</ul></Painel>
      )}
      {lista && cartao.temCredito && (
        <Painel titulo="Faturas mês a mês" lado={<span className="nota">Toque no mês</span>}>
          <Colunas meses={faturas.map((f) => f.mes)} series={[{ nome: "Fatura", cor: "var(--accent)", valores: faturas.map((f) => f.valor) }]} rotulo={`Faturas do ${cartao.banco} por mês`} destacar={mes} aoTocar={setMes} />
        </Painel>
      )}
      {parcelamentos.length > 0 && (
        <Painel titulo="Parcelas que faltam">
          <ul className="lista">
            {parcelamentos.map((p) => <Linha key={p.compraId} titulo={p.descricao} valor={reais(p.totalRestante)}
              detalhe={`${p.restantes}x de ${reais(p.valorParcela)}, até ${mesCurto(mesDe(p.ultimaFatura))}/${p.ultimaFatura.slice(2, 4)}${p.deQuem ? ` · de ${nomeDe(p.deQuem)}` : ""}`} />)}
          </ul>
        </Painel>
      )}
      <Painel titulo="Sobre este cartão" lado={<button className="btn tom" onClick={() => setEditando(true)}>Editar</button>}>
        <dl className="contas">
          <dt>Tipo</dt><dd>{cartao.temCredito && cartao.temDebito ? "Crédito e débito" : cartao.temCredito ? "Crédito" : "Débito"}</dd>
          {cartao.temCredito && <><dt>Fecha</dt><dd>dia {cartao.diaFechamento}</dd><dt>Vence</dt><dd>dia {cartao.diaVencimento}</dd></>}
          {cartao.usadoPor && cartao.usadoPor !== perfil.id && <><dt>Quem usa</dt><dd>{nomeDe(cartao.usadoPor)}</dd></>}
        </dl>
      </Painel>
      {editando && <FormCartao inicial={cartao} fechar={() => setEditando(false)} />}
    </>
  );
}
