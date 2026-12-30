// Claro ou escuro: escolha guardada neste aparelho. Sem escolha, o app abre no claro.
export type Tema = "claro" | "escuro";
const CHAVE = "entre-nos-tema";

export function temaSalvo(): Tema {
  try { return localStorage.getItem(CHAVE) === "escuro" ? "escuro" : "claro"; } catch { return "claro"; }
}

export function aplicarTema(tema: Tema) {
  document.documentElement.dataset.tema = tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", tema === "escuro" ? "#0C1220" : "#EFF3FA");
}

export function trocarTema(tema: Tema) {
  try { localStorage.setItem(CHAVE, tema); } catch { /* navegação privada: vale só até fechar */ }
  aplicarTema(tema);
}
