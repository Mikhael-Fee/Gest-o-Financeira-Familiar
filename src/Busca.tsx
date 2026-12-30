import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIAS, hojeISO, mesDe, nomeMes, somarMes, type Lancamento } from "./lancamentos";
import { reais } from "./dinheiro";
import { nomeCartao } from "./cartoes";
import { FILTRO_VAZIO, filtrar, porMes, totais, type Filtro } from "./busca";
import { Campo, Segmento } from "./Folha";
import { LinhaLancamento } from "./Linha";
import { useApp } from "./contexto";
import { msgErro, plural } from "./texto";

const PERIODOS: [string, string][] = [["3", "3 meses"], ["12", "12 meses"], ["tudo", "Tudo"]];
const POR_VEZ = 60;

/** Buscar em todos os seus lançamentos, com filtros. Tocar num resultado abre para editar. */
export function Busca() {
  const { repo, cartoes, versao } = useApp();
  const [todos, setTodos] = useState<Lancamento[] | null>(null);
  const [erro, setErro] = useState("");
  const [filtro, setFiltro] = useState<Filtro>(FILTRO_VAZIO);
  const [periodo, setPeriodo] = useState("12");
  const campo = useRef<HTMLInputElement>(null);
  const atual = mesDe(hojeISO());

  useEffect(() => campo.current?.focus(), []);
  useEffect(() => {
    let vivo = true;
    // Inclui parcelas futuras (até 4 anos à frente).
    repo.listarIntervalo("2000-01", somarMes(atual, 48))
      .then((l) => vivo && setTodos(l))
      .catch((e) => vivo && (setErro(msgErro(e)), setTodos([])));
    return () => { vivo = false; };
  }, [repo, atual, versao]);

  const resultado = useMemo(() => {
    const desde = periodo === "tudo" ? "0000-00" : somarMes(atual, -(Number(periodo) - 1));
    return filtrar((todos ?? []).filter((l) => l.data.slice(0, 7) >= desde), filtro);
  }, [todos, filtro, periodo, atual]);
  const [quantos, setQuantos] = useState(POR_VEZ);
  useEffect(() => setQuantos(POR_VEZ), [filtro, periodo]);
  const grupos = porMes(resultado.slice(0, quantos));
  const mudar = (p: Partial<Filtro>) => setFiltro({ ...filtro, ...p });
  const categorias = filtro.tipo === "entrada" ? CATEGORIAS.entrada : filtro.tipo === "saida" ? CATEGORIAS.saida : [...CATEGORIAS.saida, ...CATEGORIAS.entrada.filter((c) => !CATEGORIAS.saida.includes(c))];
  const temFiltro = filtro.texto || filtro.tipo !== "todos" || filtro.categoria || filtro.cartaoId;
  const t = totais(resultado);

  const mostrar = (x: ReturnType<typeof totais>) => [x.saiu > 0 && `saiu ${reais(x.saiu)}`, x.entrou > 0 && `entrou ${reais(x.entrou)}`, x.saiuVr > 0 && `usou ${reais(x.saiuVr)} de VR/VA`, x.entrouVr > 0 && `recebeu ${reais(x.entrouVr)} de VR/VA`].filter(Boolean).join(", ");

  return (
    <>
      <div className="busca-campo"><input ref={campo} type="search" inputMode="search" aria-label="O que você procura" placeholder="Ex.: farmácia" value={filtro.texto} onChange={(e) => mudar({ texto: e.target.value })} /></div>
      <Segmento rotulo="Tipo" valor={filtro.tipo} mudar={(x: Filtro["tipo"]) => mudar({ tipo: x, categoria: "" })} opcoes={[["todos", "Tudo"], ["saida", "Gastos"], ["entrada", "Recebidos"]]} />
      <details className="painel recolhido">
        <summary><h2>Mais filtros</h2>{temFiltro && <button type="button" className="link" onClick={(e) => { e.preventDefault(); setFiltro(FILTRO_VAZIO); }}>Limpar</button>}</summary>
        <div className="campo"><span>Período</span><Segmento rotulo="Período" valor={periodo} mudar={setPeriodo} opcoes={PERIODOS} /></div>
        <div className="duas">
          <Campo rotulo="Categoria"><select value={filtro.categoria} onChange={(e) => mudar({ categoria: e.target.value })}><option value="">Todas</option>{categorias.map((c) => <option key={c}>{c}</option>)}</select></Campo>
          <Campo rotulo="Cartão"><select value={filtro.cartaoId} onChange={(e) => mudar({ cartaoId: e.target.value })}><option value="">Todos</option><option value="sem">Sem cartão</option>{cartoes.map((c) => <option key={c.id} value={c.id}>{nomeCartao(c)}</option>)}</select></Campo>
        </div>
      </details>
      {erro && <p className="erro painel" role="alert">{erro}</p>}
      {todos === null && <p className="nota">Carregando…</p>}
      {todos && (
        <p className="nota" role="status">{resultado.length === 0 ? "Nada encontrado. Tente outra palavra ou tire algum filtro." : `${plural(resultado.length, "lançamento", "lançamentos")}: ${mostrar(t)}`}</p>
      )}
      {grupos.map((g) => (
        <section key={g.mes} className="secao">
          <div className="cabeca"><h2>{nomeMes(g.mes)}</h2>{g.mes > atual && <span className="nota">ainda vai chegar</span>}</div>
          <div className="painel"><ul className="lista">{g.itens.map((l) => <LinhaLancamento key={l.id} l={l} />)}</ul></div>
        </section>
      ))}
      {resultado.length > quantos && <button className="btn tom" onClick={() => setQuantos(quantos + POR_VEZ)}>Mostrar mais</button>}
    </>
  );
}
