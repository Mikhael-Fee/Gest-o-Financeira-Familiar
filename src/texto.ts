// Datas e valores escritos do jeito que aparecem na tela.
import { nomeMes, hojeISO } from "./lancamentos";

export const dataCurta = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}${d.slice(0, 4) !== hojeISO().slice(0, 4) ? `/${d.slice(2, 4)}` : ""}`;
export const mesSo = (m: string) => nomeMes(m).split(" ")[0].toLowerCase();
const CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const mesCurto = (m: string) => CURTOS[Number(m.slice(5, 7)) - 1];
export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
export const paraTexto = (c?: number | null) => (c ? (Math.abs(c) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "");
export const dataValida = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
export const msgErro = (e: unknown, padrao = "Algo deu errado. Tente de novo.") => (e instanceof Error ? e.message : padrao);
