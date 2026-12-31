export interface TextoDaArte { i: number; texto: string }
export interface Troca { i: number; de: string; para: string }
export function textosDaArte(html: string): TextoDaArte[];
export function arrumarTexto(t: string): string;
export function trocarTextos(html: string, trocas: Troca[]): string;
