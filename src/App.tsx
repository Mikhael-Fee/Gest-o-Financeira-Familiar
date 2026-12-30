import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChartColumn, CreditCard, House, Menu as IconeMenu, Plus, Wallet } from "lucide-react";
import { supabase, dominioLogin } from "./supabase";
import { usuarioParaEmail } from "./usuario";
import { PERFIS_DEMO, cartoesDemo, cartoesQueUsoDemo, casaDemo, devoDemo, fixosDemo, historicoDemo, lancamentosDemo, limitesDemo, saldoInicialDemo, transferenciasDemo } from "./demo";
import { AppContexto, type Aba, type Contexto, type Detalhe, type Lancar } from "./contexto";
import { Busca } from "./Busca";
import { CartaoDetalhe } from "./CartaoDetalhe";
import { Cartoes } from "./Cartoes";
import { Casa } from "./Casa";
import { Familia } from "./Familia";
import { FolhaLancar, lancamentoNovo } from "./FolhaLancar";
import { Inicio } from "./Inicio";
import { BotaoInstalar } from "./Instalar";
import { Menu } from "./Menu";
import { Resumo } from "./Resumo";
import { SeletorMes } from "./SeletorMes";
import { repositorioPrivacidadeDemo, repositorioPrivacidadeSupabase } from "./privacidade";
import { repositorioCasaDemo, repositorioCasaSupabase } from "./repositorioCasa";
import { repositorioDemo, repositorioSupabase } from "./repositorio";
import { lojaTransferenciasDemo, repositorioTransferenciasSupabase, type Transferencia } from "./transferencias";
import { hojeISO, mesDe } from "./lancamentos";
import type { Cartao } from "./cartoes";
import { msgErro } from "./texto";
import { podeGerenciarCasa, type Perfil } from "./tipos";
import { useVoltar } from "./voltar";

type Sessao = { perfil: Perfil; demo: boolean };

// A demonstração (dados de exemplo) só aparece quando o app não está ligado ao banco,
// como no computador de quem desenvolve, ou se VITE_DEMO=1. O site oficial não mostra.
const DEMO_LIGADA = !supabase || import.meta.env.VITE_DEMO === "1";

export function App() {
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const [carregando, setCarregando] = useState(Boolean(supabase));

  useEffect(() => {
    if (!supabase) return;
    const cliente = supabase;
    const carregarPerfil = async (userId: string | undefined) => {
      if (!userId) {
        setSessao((s) => (s?.demo ? s : null));
        setCarregando(false);
        return;
      }
      const { data } = await cliente.from("perfis").select("id, nome, papel").eq("id", userId).maybeSingle();
      // Renovar o login não troca de pessoa: mantém a mesma sessão para a tela não recomeçar.
      if (data) setSessao((s) => (s && !s.demo && s.perfil.id === (data as Perfil).id ? s : { perfil: data as Perfil, demo: false }));
      setCarregando(false);
    };
    cliente.auth.getSession().then(({ data }) => carregarPerfil(data.session?.user.id));
    const { data } = cliente.auth.onAuthStateChange((_e, s) => {
      void carregarPerfil(s?.user.id);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (carregando) return <div className="tela-centro">Carregando…</div>;
  if (!sessao) return <Entrar onDemo={(p) => setSessao({ perfil: p, demo: true })} />;

  return (
    <Principal sessao={sessao} trocarDemo={(p) => setSessao({ perfil: p, demo: true })}
      sair={async () => {
        if (!sessao.demo && supabase) await supabase.auth.signOut();
        setSessao(null);
      }} />
  );
}

function Entrar({ onDemo }: { onDemo: (p: Perfil) => void }) {
  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setErro("");
    setEnviando(true);
    try {
      const email = usuarioParaEmail(usuario, dominioLogin);
      const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha });
      if (error) throw new Error(error.status === 400 ? "Usuário ou senha incorretos." : "O app não conseguiu falar com o banco de dados. Confira a internet e tente de novo.");
      const { data: perfil } = await supabase.from("perfis").select("id").eq("id", data.user.id).maybeSingle();
      if (!perfil) {
        await supabase.auth.signOut();
        throw new Error("Sua conta ainda não foi liberada. Peça para quem cuida do app.");
      }
    } catch (err) {
      setErro(msgErro(err, "Não foi possível entrar. Tente de novo."));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="entrar wrap">
      <div className="marca azulejo">
        <h1>Entre Nós</h1>
        <p>O dinheiro de cada um, e o da Casa.</p>
      </div>
      {supabase ? (
        <form className="painel" onSubmit={enviar}>
          <label className="campo"><span>Usuário</span><input autoComplete="username" autoCapitalize="none" value={usuario} onChange={(e) => setUsuario(e.target.value)} required /></label>
          <label className="campo"><span>Senha</span><input type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></label>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <button className="btn" disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</button>
        </form>
      ) : (
        <p className="nota painel">O app ainda não está ligado ao banco de dados. Explore a demonstração abaixo.</p>
      )}
      {DEMO_LIGADA && (
        <section className="painel">
          <h2>Ver demonstração</h2>
          <p className="nota">Dados de exemplo. Escolha quem você quer ser:</p>
          <div className="duas">
            {PERFIS_DEMO.map((p) => <button key={p.id} className="btn tom" onClick={() => onDemo(p)}>{p.nome}</button>)}
          </div>
        </section>
      )}
      <BotaoInstalar />
    </main>
  );
}

const TITULOS: Record<Aba, string> = { inicio: "Início", casa: "Casa", cartoes: "Cartões", resumo: "Resumo", menu: "Menu", familia: "Família" };
const ABAS = [["inicio", "Início", Wallet], ["casa", "Casa", House], ["cartoes", "Cartões", CreditCard], ["resumo", "Resumo", ChartColumn]] as const;

function Principal({ sessao, sair, trocarDemo }: { sessao: Sessao; sair: () => void; trocarDemo: (p: Perfil) => void }) {
  const { perfil, demo } = sessao;
  const [aba, setAba] = useState<Aba>("inicio");
  const [detalhe, setDetalhe] = useState<Detalhe>(null);
  const [pedido, setPedido] = useState<{ l: Lancar; n: number } | null>(null);
  const [mes, setMes] = useState(() => mesDe(hojeISO()));
  const [versao, setVersao] = useState(0);
  const [familia, setFamilia] = useState<Perfil[]>(demo ? PERFIS_DEMO : []);
  const [cadastros, setCadastros] = useState<{ de: string; cartoes: Cartao[]; queUso: Cartao[]; transferencias: Transferencia[] | null }>({ de: "", cartoes: [], queUso: [], transferencias: null });
  const [aviso, setAviso] = useState<{ texto: string; desfazer?: () => Promise<void> } | null>(null);
  const contador = useRef(0);

  // Na demonstração, a Casa e as transferências são uma só para todos: trocar de pessoa mantém o que foi feito.
  const casa = useMemo(() => (demo ? repositorioCasaDemo(casaDemo()) : repositorioCasaSupabase), [demo]);
  const loja = useMemo(() => lojaTransferenciasDemo(transferenciasDemo()), []);
  const privacidade = useMemo(
    () => (demo ? repositorioPrivacidadeDemo({ "demo-filha": "situacao", "demo-pai": "tudo" }, (p) => lancamentosDemo(p)) : repositorioPrivacidadeSupabase), [demo]);
  const repos = useRef(new Map<string, ReturnType<typeof repositorioDemo>>());
  const repo = useMemo(() => {
    if (!demo) return repositorioSupabase(perfil.id);
    const r = repos.current.get(perfil.id) ?? repositorioDemo([...lancamentosDemo(perfil.id), ...historicoDemo(perfil.id)], cartoesDemo(perfil.id), devoDemo(perfil.id), cartoesQueUsoDemo(perfil.id), fixosDemo(perfil.id), limitesDemo(perfil.id), saldoInicialDemo(perfil.id));
    repos.current.set(perfil.id, r);
    return r;
  }, [demo, perfil.id]);
  const transf = useMemo(() => (demo ? loja(perfil.id, PERFIS_DEMO, repo, casa) : repositorioTransferenciasSupabase), [demo, perfil.id, loja, repo, casa]);

  useEffect(() => {
    if (demo || !supabase) return;
    supabase.from("perfis").select("id, nome, papel").order("papel").order("nome").then(({ data }) => setFamilia((data as Perfil[]) ?? []));
  }, [demo]);
  useEffect(() => {
    let vivo = true;
    // Uma falha aqui não derruba a tela: ela mostra o próprio erro ao carregar.
    Promise.all([repo.cartoes().catch(() => []), repo.cartoesQueUso().catch(() => []), transf.listar().catch(() => null)])
      .then(([cartoes, queUso, transferencias]) => vivo && setCadastros({ de: perfil.id, cartoes, queUso, transferencias }));
    return () => { vivo = false; };
  }, [repo, transf, perfil.id, versao]);
  // Outra pessoa: volta para o começo.
  useEffect(() => { setAba("inicio"); setDetalhe(null); setPedido(null); }, [perfil.id]);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), aviso.desfazer ? 8000 : 3500);
    return () => clearTimeout(t);
  }, [aviso]);

  const ir = useCallback((a: Aba) => { setDetalhe(null); setAba(a); window.scrollTo(0, 0); }, []);
  const mudou = useCallback(() => setVersao((v) => v + 1), []);
  const avisar = useCallback((texto: string, desfazer?: () => Promise<void>) => setAviso({ texto, desfazer }), []);
  const abrirDetalhe = useCallback((d: Detalhe) => { setDetalhe(d); window.scrollTo(0, 0); }, []);
  const lancar = useCallback((l: Lancar) => setPedido({ l, n: ++contador.current }), []);
  const fecharPedido = (n: number) => setPedido((p) => (p?.n === n ? null : p));
  useVoltar(() => (detalhe ? setDetalhe(null) : ir(aba === "familia" ? "menu" : "inicio")), Boolean(detalhe) || aba !== "inicio");

  const gerencia = podeGerenciarCasa(perfil);
  const meus = cadastros.de === perfil.id;
  const ctx: Contexto = {
    repo, casa, privacidade, perfil, familia, demo, gerencia, mes, setMes, versao, mudou, avisar, transf,
    nomeDe: (id) => familia.find((p) => p.id === id)?.nome ?? "Alguém",
    cartoes: meus ? cadastros.cartoes : [], queUso: meus ? cadastros.queUso : [], transferencias: meus ? cadastros.transferencias : null,
    ir, abrirDetalhe, lancar, sair,
  };
  const cartaoAberto = detalhe?.tipo === "cartao" ? ctx.cartoes.find((c) => c.id === detalhe.id) : undefined;
  const mais = () => lancar(aba === "casa" ? (gerencia ? { modo: "despesa" } : { modo: "transferir", para: "casa" })
    : { modo: "lancamento", inicial: { ...lancamentoNovo(mes), ...(cartaoAberto ? { categoria: "Compras", pagamento: cartaoAberto.temCredito ? "credito" as const : "debito" as const, cartaoId: cartaoAberto.id, deQuem: cartaoAberto.usadoPor && cartaoAberto.usadoPor !== perfil.id ? cartaoAberto.usadoPor : null } : {}) } });
  const comMes = !detalhe ? aba !== "menu" : detalhe.tipo === "cartao";
  const titulo = detalhe?.tipo === "busca" ? "Buscar" : detalhe ? cartaoAberto?.banco ?? "Cartão" : TITULOS[aba];
  const voltar = detalhe ? () => setDetalhe(null) : aba === "familia" ? () => ir("menu") : null;

  return (
    <AppContexto.Provider value={ctx}>
      <div className="app">
        <header className="topo wrap">
          <div className="linha">
            {voltar && <button className="btn-icone" aria-label="Voltar" onClick={voltar}><ArrowLeft /></button>}
            <h1>{titulo}</h1>
            {comMes && <SeletorMes />}
            {!voltar && <button className="btn-icone" aria-label="Menu" aria-pressed={aba === "menu"} onClick={() => ir(aba === "menu" ? "inicio" : "menu")}><IconeMenu /></button>}
          </div>
          {demo && (
            <div className="demo" role="group" aria-label="Demonstração, ver como">
              <span>Ver como</span>
              {PERFIS_DEMO.map((p) => <button key={p.id} aria-pressed={p.id === perfil.id} onClick={() => trocarDemo(p)}>{p.nome}</button>)}
            </div>
          )}
        </header>

        <main className="conteudo wrap" key={perfil.id}>
          {detalhe?.tipo === "busca" ? <Busca />
            : cartaoAberto ? <CartaoDetalhe key={cartaoAberto.id} cartao={cartaoAberto} />
            : aba === "inicio" ? <Inicio />
            : aba === "casa" ? (familia.length ? <Casa /> : <p className="nota">Carregando a família…</p>)
            : aba === "cartoes" ? <Cartoes />
            : aba === "resumo" ? <Resumo />
            : aba === "familia" ? <Familia />
            : <Menu />}
        </main>

        <nav className="abas" aria-label="Seções">
          <div className="abas-in">
            {ABAS.map(([id, rotulo, Icone], i) => (
              <button key={id} className={`aba aba-${i}`} aria-current={aba === id ? "page" : undefined} onClick={() => ir(id)}><i><Icone aria-hidden="true" /></i>{rotulo}</button>
            ))}
            <button className="mais" onClick={mais}><i><Plus aria-hidden="true" /></i>Adicionar</button>
          </div>
        </nav>
        {pedido && <FolhaLancar key={pedido.n} pedido={pedido.l} fechar={() => fecharPedido(pedido.n)} />}
        {aviso && (
          <div className="aviso" role="status">
            <span>{aviso.texto}</span>
            {aviso.desfazer && <button onClick={() => { const d = aviso.desfazer!; setAviso(null); d().then(() => { mudou(); avisar("Desfeito"); }).catch((e) => avisar(msgErro(e))); }}>Desfazer</button>}
          </div>
        )}
      </div>
    </AppContexto.Provider>
  );
}
