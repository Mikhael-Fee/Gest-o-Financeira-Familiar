import { ChevronLeft, ChevronRight } from "lucide-react";
import { useApp } from "./contexto";
import { hojeISO, mesDe, nomeMes, somarMes } from "./lancamentos";
import { mesCurto } from "./texto";

/** Um mês só para o app inteiro. Tocar no nome volta para o mês atual. */
export function SeletorMes() {
  const { mes, setMes } = useApp();
  const atual = mesDe(hojeISO());
  return (
    <div className="mes" role="group" aria-label="Mês">
      <button className="btn-icone" aria-label="Mês anterior" onClick={() => setMes(somarMes(mes, -1))}><ChevronLeft /></button>
      <button className="mes-nome" aria-label={`${nomeMes(mes)}${mes !== atual ? ". Voltar para o mês atual" : ""}`} aria-live="polite" onClick={() => setMes(atual)}>{mesCurto(mes)} {mes.slice(0, 4)}</button>
      <button className="btn-icone" aria-label="Próximo mês" onClick={() => setMes(somarMes(mes, 1))}><ChevronRight /></button>
    </div>
  );
}
