// Desenhos do app num lugar só. Mesmo traço em todo aparelho (emoji muda de celular para celular).
import {
  ArrowLeftRight, Banknote, BookOpen, Church, Clapperboard, CreditCard, Droplets, FileText, Flame, Handshake, House, Laptop, Lightbulb, Package,
  Pill, Car, RotateCcw, ShoppingBag, ShoppingCart, Smartphone, Sparkles, Ticket, Tv, Utensils, Wifi, type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { comCor, corBanco, corCategoria } from "./cores";
import type { Lancamento } from "./lancamentos";

const CATEGORIA: Record<string, LucideIcon> = {
  Salário: Banknote, Freela: Laptop, Benefício: Ticket, Extra: Sparkles, Reembolso: RotateCcw, Empréstimo: Handshake,
  Alimentação: Utensils, Casa: House, Transporte: Car, Cartão: CreditCard, Saúde: Pill, Lazer: Clapperboard,
  Educação: BookOpen, Compras: ShoppingBag, Igreja: Church, Outros: Package, Transferência: ArrowLeftRight,
};
// Contas da Casa não têm categoria: o desenho vem do nome (Luz, Água, Internet...).
const DESPESA: [RegExp, LucideIcon, string][] = [
  [/aluguel|condom/i, House, "azul"], [/luz|energia|enel|light|cemig|copel/i, Lightbulb, "amarelo"], [/[áa]gua|sabesp|saneamento/i, Droplets, "azul"],
  [/internet|wi-?fi|fibra/i, Wifi, "violeta"], [/g[áa]s|botij/i, Flame, "laranja"], [/mercado|feira|padaria|a[çc]ougue|sacol/i, ShoppingCart, "verde"],
  [/farm[áa]cia|rem[ée]dio/i, Pill, "magenta"], [/celular|telefone/i, Smartphone, "agua"], [/iptu|imposto|taxa/i, FileText, "cinza"], [/tv|streaming|netflix/i, Tv, "violeta"],
];

export function Ladrilho({ cor, children, classe = "" }: { cor?: string; children: ReactNode; classe?: string }) {
  return <span className={`icone${cor ? " com-cor" : ""}${classe ? ` ${classe}` : ""}`} style={cor ? comCor(cor) : undefined} aria-hidden="true">{children}</span>;
}
export function DesenhoCategoria({ categoria }: { categoria: string }) {
  const I = CATEGORIA[categoria] ?? Package;
  return <I aria-hidden="true" />;
}
/** Quadradinho da categoria. Entrada é verde, VR/VA é amarelo, saída tem a cor da categoria. */
export function IconeCategoria({ l }: { l: Pick<Lancamento, "categoria"> & Partial<Pick<Lancamento, "tipo" | "meio">> }) {
  const classe = l.meio === "beneficio" ? "beneficio" : l.tipo === "entrada" ? "entrada" : "";
  return <Ladrilho cor={classe ? undefined : corCategoria(l.categoria)} classe={classe}><DesenhoCategoria categoria={l.categoria} /></Ladrilho>;
}
export function IconeDespesa({ descricao }: { descricao: string }) {
  const [, I, cor] = DESPESA.find(([r]) => r.test(descricao)) ?? [null, House, "azul"];
  return <Ladrilho cor={`var(--c-${cor})`}><I /></Ladrilho>;
}
export const IconeBanco = ({ banco, classe = "" }: { banco: string; classe?: string }) => <Ladrilho cor={corBanco(banco)} classe={`banco ${classe}`}>{banco.slice(0, 2)}</Ladrilho>;
export const Inicial = ({ nome }: { nome: string }) => <span className="avatar" aria-hidden="true">{nome.slice(0, 1)}</span>;
