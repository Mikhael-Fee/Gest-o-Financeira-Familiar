import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { estaPago, hojeISO, mesDe, type Lancamento } from "./lancamentos";
import { reais } from "./dinheiro";
import { diaDoMes, nomeCartao, nomeEmprestado, type Cartao } from "./cartoes";
import { IconeBanco } from "./icones";
import { Linha, Painel } from "./Linha";
import { FormCartao } from "./FormCartao";
import { useApp } from "./contexto";
import { lancamentoNovo } from "./FolhaLancar";
import { dataCurta, mesSo, msgErro } from "./texto";

/** Vencimento no mês, já ajustado para meses curtos. */
export const vencimentoNoMes = (c: Cartao, mes: string) => (c.diaVencimento ? diaDoMes(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), c.diaVencimento) : null);
export function situacaoFatura(itens: Lancamento[], vence: string | null) {
  const falta = itens.filter((l) => !estaPago(l)).reduce((s, l) => s + l.valor, 0);
  if (!itens.length) return { falta, texto: "Sem compras", atrasada: false, paga: false };
  if (!falta) return { falta, texto: "Paga", atrasada: false, paga: true };
  const v = itens[0]?.data ?? vence;
  return v && v < hojeISO() ? { falta, texto: `Atrasada, era ${dataCurta(v)}`, atrasada: true, paga: false } : { falta, texto: v ? `Vence ${dataCurta(v)}` : "Aberta", atrasada: false, paga: false };
}

export function Cartoes() {
  const { repo, cartoes, queUso, mes, versao, nomeDe, perfil, abrirDetalhe, lancar } = useApp();
  const [lista, setLista] = useState<Lancamento[] | null>(null);
  const [devo, setDevo] = useState<(Lancamento & { dono: string })[]>([]);
  const [erro, setErro] = useState("");
  const [novo, setNovo] = useState(false);
  useEffect(() => {
    let v = true;
    Promise.all([repo.listar(mes), repo.devo()]).then(([l, dv]) => { if (v) { setLista(l); setDevo(dv); setErro(""); } }).catch((e) => v && setErro(msgErro(e)));
    return () => { v = false; };
  }, [repo, mes, versao]);
  const fatura = (c: Cartao) => (lista ?? []).filter((l) => l.cartaoId === c.id && l.pagamento === "credito");
  const soma = (ls: Lancamento[]) => ls.reduce((s, l) => s + l.valor, 0);
  const total = cartoes.reduce((s, c) => s + soma(fatura(c)), 0);
  const falta = cartoes.reduce((s, c) => s + situacaoFatura(fatura(c), null).falta, 0);

  return (
    <>
      {erro && <p className="erro painel" role="alert">{erro}</p>}
      {cartoes.length > 0 && (
        <section className="destaque">
          <span className="destaque-topo">Faturas de {mesSo(mes)}</span>
          <span className="saldo">{reais(total)}</span>
          <small className="destaque-nota">{total === 0 ? "Nenhuma compra no crédito" : falta === 0 ? "Tudo pago" : falta === total ? "Ainda não pagas" : `Falta pagar ${reais(falta)}`}</small>
        </section>
      )}
      <Painel titulo="Meus cartões" lado={<button className="btn tom" onClick={() => setNovo(true)}>+ Cartão</button>}>
        {cartoes.length === 0 && <p className="nota">Cadastre seu cartão para o app somar a fatura e as parcelas para você.</p>}
        <ul className="lista">
          {cartoes.map((c) => {
            const itens = fatura(c);
            const s = situacaoFatura(itens, vencimentoNoMes(c, mes));
            const usa = c.usadoPor && c.usadoPor !== perfil.id ? ` · ${nomeDe(c.usadoPor)} usa` : "";
            return (
              <li key={c.id}>
                <button className="item" onClick={() => abrirDetalhe({ tipo: "cartao", id: c.id })}>
                  <IconeBanco banco={c.banco} />
                  <span className="texto"><b>{nomeCartao(c)}</b><span className={s.atrasada ? "atrasada" : undefined}>{c.temCredito ? s.texto : "Só débito"}{usa}</span></span>
                  {c.temCredito && <span className={`valor ${s.paga ? "apagado" : ""}`}>{reais(soma(itens))}</span>}
                  <ChevronRight className="seta-item" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </Painel>
      {queUso.length > 0 && (
        <Painel titulo="Emprestados para você">
          <ul className="lista">
            {queUso.map((c) => {
              const deve = devo.filter((l) => l.cartaoId === c.id && !l.pagamentoInformadoEm && mesDe(l.data) <= mes).reduce((s, l) => s + l.valor, 0);
              return <Linha key={c.id} icone={<IconeBanco banco={c.banco} />} titulo={nomeEmprestado(c, nomeDe(c.dono))} detalhe={deve ? `Você deve ${reais(deve)}` : `Fecha dia ${c.diaFechamento}, vence dia ${c.diaVencimento}`}
                acao={c.temCredito && <button className="btn tom" onClick={() => lancar({ modo: "lancamento", solto: true, inicial: { ...lancamentoNovo(mes), categoria: "Compras", pagamento: "credito", cartaoId: c.id, deQuem: perfil.id, dono: c.dono } })}>+ Compra</button>} />;
            })}
          </ul>
        </Painel>
      )}
      {novo && <FormCartao fechar={() => setNovo(false)} />}
    </>
  );
}
