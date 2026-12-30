import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { lerValor } from "./dinheiro";
import { useVoltar } from "./voltar";

const FOCAVEIS = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), summary, [tabindex="0"]';

/**
 * Folha que sobe de baixo. Fecha no X, no Esc, tocando fora ou no Voltar do celular;
 * se algo já foi digitado, pergunta antes de descartar. O botão de salvar fica sempre à vista.
 */
export function Folha({ titulo, topo, children, resumo, fechar, salvar, apagar, textoApagar = "Apagar", textoSalvar = "Salvar", soLer = false }: {
  titulo: string;
  /** Fica preso no alto, junto do título (ex.: Gastei / Recebi). */
  topo?: ReactNode;
  children: ReactNode;
  /** Uma linha acima do botão de salvar, com o que vai acontecer. */
  resumo?: ReactNode;
  fechar: () => void;
  salvar?: () => Promise<string | void>; // retorna mensagem de erro de validação, se houver
  apagar?: () => Promise<void>;
  textoApagar?: string;
  textoSalvar?: string;
  soLer?: boolean;
}) {
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState<"apagar" | "descartar" | null>(null);
  const [sujo, setSujo] = useState(false);
  const caixa = useRef<HTMLFormElement>(null);

  const tentarFechar = () => {
    if (ocupado) return;
    if (sujo) setConfirmar("descartar");
    else fechar();
  };
  useVoltar(tentarFechar);

  // Foco: entra na folha ao abrir e volta para onde estava ao fechar. A página de trás não rola.
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    (caixa.current?.querySelector<HTMLElement>("[data-foco]") ?? caixa.current)?.focus();
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = rolagem;
      antes?.focus?.();
    };
  }, []);

  function tecla(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      tentarFechar();
    }
    if (e.key !== "Tab" || !caixa.current) return;
    const itens = [...caixa.current.querySelectorAll<HTMLElement>(FOCAVEIS)].filter((x) => x.offsetParent !== null);
    const [primeiro, ultimo] = [itens[0], itens[itens.length - 1]];
    if (e.shiftKey && (document.activeElement === primeiro || document.activeElement === caixa.current)) { e.preventDefault(); ultimo?.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro?.focus(); }
  }

  async function rodar(acao: () => Promise<string | void>) {
    if (ocupado) return;
    setErro("");
    setOcupado(true);
    try {
      const msg = await acao();
      if (msg) setErro(msg);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Algo deu errado. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="fundo-folha" onKeyDown={tecla} onMouseDown={(e) => e.target === e.currentTarget && tentarFechar()}>
      <form ref={caixa} className="folha" role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} noValidate
        onInput={() => setSujo(true)} onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (salvar) void rodar(salvar); else fechar(); }}>
        <header className="folha-topo">
          <div className="linha"><h2>{titulo}</h2><button type="button" className="btn-icone" aria-label="Fechar" onClick={tentarFechar}><X /></button></div>
          {topo}
        </header>
        <div className="folha-corpo">
          {children}
          {apagar && confirmar !== "apagar" && <button type="button" className="link-perigo" onClick={() => setConfirmar("apagar")}>{textoApagar}</button>}
        </div>
        <footer className="folha-pe">
          {erro && <p className="erro" role="alert">{erro}</p>}
          {confirmar ? (
            <div className="confirmar" role="alert">
              <p>{confirmar === "apagar" ? `${textoApagar}? Não dá para desfazer.` : "Descartar o que você digitou?"}</p>
              <div className="duas">
                <button type="button" className="btn secundario" onClick={() => setConfirmar(null)}>{confirmar === "apagar" ? "Manter" : "Continuar"}</button>
                <button type="button" className="btn perigo" disabled={ocupado} onClick={() => (confirmar === "apagar" ? void rodar(async () => apagar!()) : fechar())}>{confirmar === "apagar" ? "Sim, apagar" : "Descartar"}</button>
              </div>
            </div>
          ) : (
            <>
              {resumo && <div className="folha-resumo">{resumo}</div>}
              <button className="btn" disabled={ocupado}>{soLer ? "Fechar" : ocupado ? "Salvando…" : textoSalvar}</button>
            </>
          )}
        </footer>
      </form>
    </div>
  );
}

export function Segmento<T extends string>({ rotulo, valor, opcoes, mudar }: {
  rotulo: string;
  valor: T | null;
  opcoes: [T, string][];
  mudar: (v: T) => void;
}) {
  return (
    <div className="segmento" role="group" aria-label={rotulo} style={{ gridTemplateColumns: `repeat(${opcoes.length}, minmax(0, 1fr))` }}>
      {opcoes.map(([v, t]) => (
        <button key={v} type="button" aria-pressed={valor === v} onClick={() => mudar(v)}>{t}</button>
      ))}
    </div>
  );
}

/** Botões soltos que quebram de linha (cartões, bancos, parcelas, dias). */
export function Fichas<T extends string>({ rotulo, valor, opcoes, mudar }: { rotulo: string; valor: T | null; opcoes: [T, ReactNode][]; mudar: (v: T) => void }) {
  return (
    <div className="fichas" role="group" aria-label={rotulo}>
      {opcoes.map(([v, t]) => <button key={v} type="button" aria-pressed={valor === v} onClick={() => mudar(v)}>{t}</button>)}
    </div>
  );
}

/** Valor grande, primeira coisa da folha. */
export function CampoValor({ rotulo = "Valor", valor, mudar, foco = false }: { rotulo?: string; valor: string; mudar: (v: string) => void; foco?: boolean }) {
  return (
    <label className="campo-valor">
      <span>{rotulo}</span>
      <span className="campo-valor-linha"><i aria-hidden="true">R$</i>
        <input inputMode="decimal" autoComplete="off" placeholder="0,00" value={valor} {...(foco ? { "data-foco": "" } : {})} onChange={(e) => mudar(e.target.value.replace(/[^\d.,-]/g, ""))}
          onBlur={() => { const c = lerValor(valor); if (c !== null) mudar((c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 })); }} />
      </span>
    </label>
  );
}

export const Campo = ({ rotulo, children }: { rotulo: string; children: ReactNode }) => <label className="campo"><span>{rotulo}</span>{children}</label>;
export const Marcar = ({ marcado, mudar, children }: { marcado: boolean; mudar: (v: boolean) => void; children: ReactNode }) => (
  <label className="marcar"><input type="checkbox" checked={marcado} onChange={(e) => mudar(e.target.checked)} /><span>{children}</span></label>
);
