import { useState } from "react";
import { BANCOS, vencimentoDaCompra, type Cartao } from "./cartoes";
import { Campo, Fichas, Folha, Segmento } from "./Folha";
import { useApp } from "./contexto";
import { comCor, corBanco } from "./cores";
import { hojeISO } from "./lancamentos";
import { dataCurta } from "./texto";

/** Cadastrar ou mudar um cartão. */
export function FormCartao({ inicial, fechar, pronto }: { inicial?: Cartao; fechar: () => void; pronto?: (banco: string) => void }) {
  const { repo, perfil: eu, familia, mudou, avisar } = useApp();
  const conhecido = !inicial || BANCOS.includes(inicial.banco);
  const [banco, setBanco] = useState<string | null>(inicial ? (conhecido ? inicial.banco : "Outro") : null);
  const [outro, setOutro] = useState(conhecido ? "" : inicial!.banco);
  const [apelido, setApelido] = useState(inicial?.apelido ?? "");
  const [funcoes, setFuncoes] = useState<"credito" | "debito" | "ambos">(!inicial || (inicial.temCredito && inicial.temDebito) ? "ambos" : inicial.temDebito ? "debito" : "credito");
  const [usadoPor, setUsadoPor] = useState(inicial?.usadoPor && inicial.usadoPor !== eu.id ? inicial.usadoPor : "");
  const [fecha, setFecha] = useState(String(inicial?.diaFechamento ?? ""));
  const [vence, setVence] = useState(String(inicial?.diaVencimento ?? ""));
  const temCredito = funcoes !== "debito";
  const dia = (t: string) => { const n = parseInt(t, 10); return n >= 1 && n <= 31 ? n : null; };
  const so = (t: string) => t.replace(/\D/g, "").slice(0, 2);
  const fatura = temCredito && dia(fecha) && dia(vence) ? vencimentoDaCompra(hojeISO(), dia(fecha)!, dia(vence)!) : null;

  return (
    <Folha titulo={inicial ? "Editar cartão" : "Novo cartão"} fechar={fechar} textoSalvar="Salvar cartão" resumo={fatura && <>Uma compra hoje cai na fatura de <b>{dataCurta(fatura)}</b>.</>}
      textoApagar="Remover cartão" apagar={inicial ? async () => { await repo.removerCartao(inicial.id); fechar(); avisar("Cartão removido"); mudou(); } : undefined}
      salvar={async () => {
        const nome = banco === "Outro" ? outro.trim() : banco;
        if (!nome) return banco ? "Escreva o nome do banco." : "Escolha o banco.";
        if (temCredito && (!dia(fecha) || !dia(vence))) return "Informe o dia em que a fatura fecha e o dia em que vence (1 a 31).";
        await repo.salvarCartao({ id: inicial?.id, banco: nome, apelido: apelido.trim() || null, temCredito, temDebito: funcoes !== "credito", diaFechamento: temCredito ? dia(fecha) : null, diaVencimento: temCredito ? dia(vence) : null, usadoPor: temCredito ? usadoPor || null : null });
        avisar("Cartão salvo");
        if (pronto) pronto(nome);
        else { fechar(); mudou(); }
      }}>
      <div className="campo"><span>Qual banco?</span>
        <Fichas rotulo="Banco" valor={banco} mudar={setBanco} opcoes={[...BANCOS, "Outro"].map((b) => [b, <><span className="ponto-cor" style={comCor(corBanco(b))} aria-hidden="true" />{b}</>])} />
      </div>
      {banco === "Outro" && <Campo rotulo="Nome do banco"><input value={outro} maxLength={30} onChange={(e) => setOutro(e.target.value)} /></Campo>}
      <div className="campo"><span>O cartão é de</span>
        <Segmento rotulo="Funções" valor={funcoes} mudar={setFuncoes} opcoes={[["ambos", "Crédito e débito"], ["credito", "Só crédito"], ["debito", "Só débito"]]} />
      </div>
      {temCredito && (
        <div className="duas">
          <Campo rotulo="Fatura fecha dia"><input inputMode="numeric" value={fecha} onChange={(e) => setFecha(so(e.target.value))} placeholder="Ex.: 3" /></Campo>
          <Campo rotulo="Fatura vence dia"><input inputMode="numeric" value={vence} onChange={(e) => setVence(so(e.target.value))} placeholder="Ex.: 10" /></Campo>
        </div>
      )}
      <details className="mais-opcoes" open={Boolean(inicial)}>
        <summary>Mais opções</summary>
        <Campo rotulo="Apelido (opcional)"><input value={apelido} maxLength={30} onChange={(e) => setApelido(e.target.value)} placeholder="Ex.: final 1234" /></Campo>
        {temCredito && (
          <Campo rotulo="Quem usa este cartão?">
            <select value={usadoPor} onChange={(e) => setUsadoPor(e.target.value)}>
              <option value="">Eu</option>
              {familia.filter((p) => p.id !== eu.id).map((p) => <option key={p.id} value={p.id}>{p.nome} (me paga depois)</option>)}
            </select>
          </Campo>
        )}
      </details>
    </Folha>
  );
}
