// Gráfico de colunas. Toda coluna usa a mesma escala; o valor vai fora dela, para não mudar a altura.
import { reais } from "./dinheiro";
import { nomeMes } from "./lancamentos";
import { mesCurto } from "./texto";

/** Valor curto para caber em cima da coluna: 860 · 1,3 mil. */
export function curto(c: number) {
  const r = Math.abs(c) / 100;
  const s = r >= 1000 ? `${(r / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : Math.round(r).toLocaleString("pt-BR");
  return `${c < 0 ? "−" : ""}${s}`;
}
export type Serie = { nome: string; cor: string; valores: number[] };
const ALTURA = 120;

export function Colunas({ meses, series, rotulo, destacar, aoTocar }: { meses: string[]; series: Serie[]; rotulo: string; destacar?: string; aoTocar: (mes: string) => void }) {
  const todos = series.flatMap((s) => s.valores);
  const max = Math.max(0, ...todos);
  const min = Math.min(0, ...todos);
  const px = (v: number) => (max - min ? Math.max(v ? 2 : 0, (Math.abs(v) / (max - min)) * ALTURA) : 0);
  const zero = max - min ? (max / (max - min)) * ALTURA : ALTURA;
  const umaSerie = series.length === 1;
  return (
    <figure className="colunas" aria-label={rotulo}>
      {!umaSerie && <ul className="legenda-cores">{series.map((s) => <li key={s.nome}><span className="ponto-cor" style={{ background: s.cor }} aria-hidden="true" />{s.nome}</li>)}</ul>}
      <div className="colunas-area">
        {meses.map((m, i) => (
          <button key={m} type="button" className="coluna" aria-pressed={m === destacar} aria-label={`${nomeMes(m)}: ${series.map((s) => `${umaSerie ? "" : `${s.nome} `}${reais(s.valores[i])}`).join(", ")}`} onClick={() => aoTocar(m)}>
            <span className="coluna-valor">{umaSerie && series[0].valores[i] !== 0 ? curto(series[0].valores[i]) : ""}</span>
            <span className="coluna-area" style={{ height: ALTURA }}>
              <span className="linha-zero" style={{ top: zero }} />
              {series.map((s) => {
                const v = s.valores[i];
                return <span key={s.nome} className="pilar-vao"><span className={`pilar${v < 0 ? " negativo" : ""}`} style={{ height: px(v), top: v < 0 ? zero : zero - px(v), background: s.cor }} /></span>;
              })}
            </span>
            <span className="coluna-mes">{mesCurto(m)}</span>
          </button>
        ))}
      </div>
    </figure>
  );
}
