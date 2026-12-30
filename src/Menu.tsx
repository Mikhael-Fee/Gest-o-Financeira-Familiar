import { useEffect, useState, type ReactNode } from "react";
import { ChevronRight, CreditCard, Gauge, KeyRound, LogOut, PiggyBank, Repeat, Search, Users } from "lucide-react";
import { hojeISO, mesDe, nomeMes } from "./lancamentos";
import { lerValor, reais } from "./dinheiro";
import type { Limites, NovoRecorrente, Recorrente } from "./fixos";
import { FIXO_NOVO, FormFixo, FormLimites, descreverFixo } from "./Fixos";
import { Campo, Folha, Segmento } from "./Folha";
import { IconeCategoria, Inicial, Ladrilho } from "./icones";
import { BotaoInstalar } from "./Instalar";
import { Linha, Painel } from "./Linha";
import { TrocarSenha } from "./Senha";
import { useApp } from "./contexto";
import { temaSalvo, trocarTema, type Tema } from "./tema";
import { msgErro, paraTexto, plural } from "./texto";
import { ROTULO_PAPEL } from "./tipos";

/** Tudo o que se mexe pouco. */
export function Menu() {
  const { repo, perfil, cartoes, demo, versao, mudou, avisar, ir, abrirDetalhe, sair } = useApp();
  const [fixos, setFixos] = useState<Recorrente[]>([]);
  const [limites, setLimites] = useState<Limites>({});
  const [saldo, setSaldo] = useState<{ mes: string; valor: number } | null>(null);
  const [erro, setErro] = useState("");
  const [fixo, setFixo] = useState<NovoRecorrente | null>(null);
  const [aberto, setAberto] = useState<"limites" | "saldo" | "senha" | null>(null);
  useEffect(() => {
    let v = true;
    Promise.all([repo.recorrentes(), repo.limites(), repo.saldoInicial()]).then(([f, l, s]) => { if (v) { setFixos(f); setLimites(l); setSaldo(s); setErro(""); } }).catch((e) => v && setErro(msgErro(e)));
    return () => { v = false; };
  }, [repo, versao]);
  const [tema, setTema] = useState<Tema>(temaSalvo);
  const nLimites = Object.keys(limites).length;
  const pronto = (texto: string) => { setFixo(null); setAberto(null); avisar(texto); mudou(); };

  return (
    <>
      <div className="quem"><Inicial nome={perfil.nome} /><span className="texto"><b>{perfil.nome}</b><span>{ROTULO_PAPEL[perfil.papel]}</span></span></div>
      {erro && <p className="erro painel" role="alert">{erro}</p>}
      <Painel>
        <ul className="lista">
          <Item icone={<Search />} titulo="Buscar lançamentos" detalhe="Tudo o que você já lançou" abrir={() => abrirDetalhe({ tipo: "busca" })} />
          <Item icone={<Users />} titulo="Família" detalhe="Ver a família e escolher o que você mostra" abrir={() => ir("familia")} />
          <Item icone={<CreditCard />} titulo="Meus cartões" detalhe={cartoes.length ? plural(cartoes.length, "cartão", "cartões") : "Cadastrar"} abrir={() => ir("cartoes")} />
          <Item icone={<Gauge />} titulo="Limites de gasto" detalhe={nLimites ? plural(nLimites, "categoria com limite", "categorias com limite") : "Quanto quer gastar no máximo"} abrir={() => setAberto("limites")} />
          <Item icone={<PiggyBank />} titulo="Saldo inicial" detalhe={saldo ? `${reais(saldo.valor)} em ${nomeMes(saldo.mes).toLowerCase()}` : "Quanto você tinha ao começar"} abrir={() => setAberto("saldo")} />
        </ul>
      </Painel>
      <Painel titulo="Aparência">
        <Segmento rotulo="Aparência" valor={tema} mudar={(t) => { setTema(t); trocarTema(t); }} opcoes={[["claro", "Claro"], ["escuro", "Escuro"]]} />
      </Painel>
      <Painel titulo="Todo mês" lado={<button className="btn tom" onClick={() => setFixo({ ...FIXO_NOVO })}>+ Novo</button>}>
        {fixos.length === 0 && <p className="nota"><Repeat className="icone-texto" aria-hidden="true" /> Salário, aluguel, assinaturas: cadastre uma vez e só confirme a cada mês.</p>}
        <ul className="lista">{fixos.map((f) => <Linha key={f.id} icone={<IconeCategoria l={f} />} titulo={f.descricao} detalhe={descreverFixo(f, cartoes)} valor={`${f.tipo === "entrada" ? "+" : "−"}${reais(f.valor)}`} tom={f.tipo === "entrada" ? "entrada" : undefined} abrir={() => setFixo(f)} />)}</ul>
      </Painel>
      <Painel>
        <ul className="lista">
          <Item icone={<KeyRound />} titulo="Trocar senha" detalhe={demo ? "Não funciona na demonstração" : undefined} abrir={() => setAberto("senha")} />
          <Item icone={<LogOut />} titulo="Sair da conta" abrir={sair} />
        </ul>
      </Painel>
      <BotaoInstalar />

      {fixo && <FormFixo inicial={fixo} cartoes={cartoes} fechar={() => setFixo(null)} salvar={async (r) => { await repo.salvarRecorrente(r); pronto("Salvo"); }}
        parar={fixo.id ? async () => { await repo.pararRecorrente(fixo.id!); pronto("Não repete mais"); } : undefined} />}
      {aberto === "limites" && <FormLimites inicial={limites} fechar={() => setAberto(null)} salvar={async (m) => { for (const [c, v] of Object.entries(m)) await repo.salvarLimite(c, v); pronto("Limites salvos"); }} />}
      {aberto === "saldo" && <FormSaldo inicial={saldo} fechar={() => setAberto(null)} pronto={() => pronto("Saldo inicial salvo")} />}
      {aberto === "senha" && <TrocarSenha fechar={() => setAberto(null)} pronto={() => pronto("Senha trocada")} />}
    </>
  );
}

const Item = ({ icone, titulo, detalhe, abrir }: { icone: ReactNode; titulo: string; detalhe?: string; abrir: () => void }) => (
  <li><button className="item" onClick={abrir}><Ladrilho>{icone}</Ladrilho><span className="texto"><b>{titulo}</b>{detalhe && <span>{detalhe}</span>}</span><ChevronRight className="seta-item" aria-hidden="true" /></button></li>
);

function FormSaldo({ inicial, fechar, pronto }: { inicial: { mes: string; valor: number } | null; fechar: () => void; pronto: () => void }) {
  const { repo } = useApp();
  const [valor, setValor] = useState(inicial ? `${inicial.valor < 0 ? "-" : ""}${paraTexto(inicial.valor) || "0"}` : "");
  const [mes, setMes] = useState(inicial?.mes ?? mesDe(hojeISO()));
  return (
    <Folha titulo="Saldo inicial" fechar={fechar} textoApagar="Tirar saldo inicial" apagar={inicial ? async () => { await repo.salvarSaldoInicial(null); pronto(); } : undefined}
      salvar={async () => {
        const t = valor.trim().replace(/^-/, "");
        const v = /^0+([.,]0{1,2})?$/.test(t) ? 0 : lerValor(t);
        if (v === null) return "Confira o valor, como 1.200,00.";
        if (!/^\d{4}-\d{2}$/.test(mes)) return "Escolha o mês.";
        await repo.salvarSaldoInicial({ mes, valor: valor.trim().startsWith("-") ? -v : v });
        pronto();
      }}>
      <p className="nota">Quanto você tinha no banco no primeiro dia do mês em que começou a usar o app. O saldo somado do Início parte daqui.</p>
      <Campo rotulo="Valor (R$)"><input inputMode="text" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" /></Campo>
      <Campo rotulo="No começo de"><input type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></Campo>
      <p className="nota">Estava no negativo? Comece com o sinal de menos.</p>
    </Folha>
  );
}
