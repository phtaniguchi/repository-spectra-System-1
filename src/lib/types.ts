// Modelos de dados. Os nomes seguem os campos já gravados pela versão anterior.

export type Estagio = "lead" | "contato" | "diagnostico" | "proposta" | "negociacao" | "ganho" | "perdido";
export const ESTAGIOS: { k: Estagio; n: string; dica: string }[] = [
  { k: "lead", n: "Lead novo", dica: "Toda conexão começa aqui." },
  { k: "contato", n: "Contato iniciado", dica: "Hora de abrir a conversa." },
  { k: "diagnostico", n: "Diagnóstico", dica: "Entenda o próximo desafio." },
  { k: "proposta", n: "Proposta enviada", dica: "Mostre o que podemos criar." },
  { k: "negociacao", n: "Negociação", dica: "Mais perto de um novo sim." },
];
export const ORIGENS = ["Indicação", "Instagram", "WhatsApp", "Site", "Prospecção ativa", "Evento / networking", "Cliente atual", "Outro"];
export const SERVICOS = ["Conteúdo orgânico", "Tráfego pago", "Serviços comerciais", "Estruturação de perfil", "Kit de marca", "Outros"];
export const REDES = ["instagram", "tiktok", "youtube", "facebook", "linkedin"] as const;
export type Rede = (typeof REDES)[number];

export interface Contrato {
  titulo: string;
  status: "Ativo" | "Pendente" | "Encerrado" | "Cancelado";
  tipo: "recorrente" | "pontual";
  inicio?: string;
  fim?: string;
  arquivo?: string;
  servicos: string[];
  escopo?: string;
  valor: number | "";
  repeticoes: number;
  periodicidade: "Mensal" | "Trimestral" | "Semestral" | "Anual" | "Única";
  pagamento: "PIX" | "Boleto" | "Transferência" | "Cartão de crédito" | "Dinheiro" | "Outro";
  primeiraCobranca?: string;
}

export interface Oportunidade {
  nome: string;
  handle?: string;
  segmento?: string;
  status: "Ativo" | "Inativo";
  whatsapp?: string;
  whatsappIntl?: boolean;
  email?: string;
  cidade?: string;
  origem?: string;
  estagio: Estagio;
  responsavel?: string;
  valor?: number;
  proximoPasso?: string;
  proximoPassoTexto?: string;
  servicos?: string[];
  notas?: string;
  redes?: Partial<Record<Rede, string>>;
  contratos?: Contrato[];
  motivoPerda?: string;
  criadoEm?: string;
  atualizadoEm?: string;
}

export interface Cliente {
  nome: string;
  segmento?: string;
  handle?: string;
  cidade?: string;
  status: "Ativo" | "Pausado" | "Encerrado";
  /** Períodos em que o cliente não estava ativo. Quem escreve é o banco. */
  foraDe?: { de: string | null; ate: string | null }[];
  tipo: "Recorrente" | "Pontual" | "Misto";
  servicos?: string[];
  whatsapp?: string;
  email?: string;
  drive?: string;
  cor?: string | null;
  fotoId?: string | null;
  redes?: Partial<Record<Rede, string>>;
  excluido?: boolean;
  areaArquivada?: boolean;
  portalToken?: string;
  portalAtivo?: boolean;
  /** Valores não ficam aqui: a equipe toda lê a ficha. O que o cliente paga está em fin_contratos (lib/financeiro). */
  meta?: { metaLeadsMes?: number };
  /** O jeito de editar os Reels deste cliente: "Editar vídeo" já abre com ele. */
  edicao?: JeitoDeEditar | null;
  atualizadoEm?: string;
}

/** As escolhas de edição guardadas no cliente (ver lib/edicaoOpcoes) e o que o Editor precisa saber dele. */
export interface JeitoDeEditar { estilo: string; legenda?: string; gancho?: string; ritmo?: string; visual?: string; letra?: string; forca?: string; som?: string; /** Cor da palavra forte, #rrggbb. */ cor?: string; manter?: string; evitar?: string; em?: string }

export const APROV = ["Rascunho", "Em aprovação", "Ajuste", "Aprovado"] as const;
export type Aprov = (typeof APROV)[number];
export const PUBLICACAO = ["Não programado", "Programação manual", "Programação automática", "Publicar agora", "Publicado"] as const;
export const FORMATOS = ["Estático", "Carrossel", "Reels"] as const;
export const REDES_POST = ["Instagram", "Facebook", "TikTok", "LinkedIn", "YouTube Shorts", "X", "Pinterest"];
export const ETAPAS_POST = [
  { k: "tema", n: "Tema", t: "A ideia que move o post" },
  { k: "roteiro", n: "Roteiro", t: "Roteiro, cena por cena" },
  { k: "direcao", n: "Direção", t: "Direção de gravação e fotografia" },
  { k: "midia", n: "Mídia", t: "A criação ganha forma" },
  { k: "legenda", n: "Legenda", t: "As palavras que conectam" },
] as const;
export type EtapaKey = (typeof ETAPAS_POST)[number]["k"];

export interface MidiaItem { id: string; nome?: string; tipo?: string; /** Foto que veio do banco do cliente, e não de um envio dentro do post. */ banco?: boolean; /** Carrossel com movimento: o vídeo desta tela. A imagem (`id`) continua sendo a arte, e é ela que vai para o Facebook. */ video?: string }
/** Capa do Reels, feita com uma cena do vídeo (`video` é o id da mídia de onde ela saiu). */
export interface CapaDoReels { id: string; nome?: string; video: string }
/** Um começo possível do Reels, escrito pelo Redator (ver lib/ganchos). */
export interface Gancho { /** De que tipo é, em até 3 palavras: pergunta, erro comum… */ jeito?: string; fala: string; cena?: string; tela?: string }
/** Fotos da arte do post: escolhidas no banco do cliente ou confirmadas pela equipe. */
export interface MaterialDoPost { fotos: MidiaItem[]; em: string; /** Por que estas fotos, quando a escolha foi automática. */ agente?: string; /** Estilo do carrossel escolhido pela equipe (ver lib/estiloCarrossel). Sem ele, o Designer decide. */ estilo?: string; /** Carrossel com movimento e som. */ movimento?: boolean }
/** O post é o modelo dos próximos do mesmo tipo (ver lib/modelo). */
export interface MarcaDeModelo { em: string; /** O que a equipe quer que os próximos repitam. */ nota?: string }
export interface Post {
  clienteId: string;
  status?: Aprov; // resumo das etapas, lido pelo portal
  titulo: string;
  data?: string;
  hora?: string;
  mes?: string;
  canal: "Feed" | "Stories";
  formato: (typeof FORMATOS)[number];
  redes: string[];
  tags?: string[];
  publicacao?: (typeof PUBLICACAO)[number];
  etapas: {
    tema: { texto: string; refs: string[]; status: Aprov };
    roteiro: { texto: string; /** Os três começos do Reels; o escolhido está no alto do texto. */ ganchos?: Gancho[]; status: Aprov };
    direcao: { texto: string; edicao?: string; status: Aprov };
    midia: { itens: MidiaItem[]; capaId?: string; capa?: CapaDoReels; status: Aprov };
    legenda: { texto: string; status: Aprov };
  };
  rodadasAjuste?: number;
  /** Sem isto, a arte não é pedida sozinha (`_diretor_passa_post`). */
  material?: MaterialDoPost | null;
  /** Nenhuma foto do banco combinou com o post, e o que falta. */
  escolha?: { em: string; falta: string } | null;
  modelo?: MarcaDeModelo | null;
  geradoPorAgente?: string;
}

export const postStatus = (p: Post): Aprov => {
  const s = ETAPAS_POST.map((e) => p.etapas?.[e.k]?.status ?? "Rascunho");
  if (s.every((x) => x === "Aprovado")) return "Aprovado";
  if (s.some((x) => x === "Ajuste")) return "Ajuste";
  if (s.some((x) => x === "Em aprovação")) return "Em aprovação";
  return "Rascunho";
};

/**
 * O campo "status" do post é o que o portal do cliente lê: "Rascunho" não aparece para ele.
 * Enquanto a equipe não aprovou tudo, o cliente não vê o post; o que já estava liberado continua visível.
 */
export const resumoPortal = (p: Post): Aprov => {
  const s = postStatus(p);
  return s === "Aprovado" || (p.status && p.status !== "Rascunho") ? s : "Rascunho";
};

export const emptyPost = (clienteId: string, data?: string): Post => ({
  clienteId, titulo: "", data, hora: "10:00", mes: data?.slice(0, 7), canal: "Feed", formato: "Estático",
  redes: ["Instagram"], tags: [], publicacao: "Não programado",
  etapas: {
    tema: { texto: "", refs: ["", "", ""], status: "Rascunho" },
    roteiro: { texto: "", status: "Rascunho" },
    direcao: { texto: "", edicao: "", status: "Rascunho" },
    midia: { itens: [], status: "Rascunho" },
    legenda: { texto: "", status: "Rascunho" },
  },
});

export const STATUS_TAREFA = ["A fazer", "Em andamento", "Aguardando", "Concluída"] as const;
export interface Tarefa {
  clienteId: string;
  titulo: string;
  descricao?: string;
  grupoId: string;
  status: (typeof STATUS_TAREFA)[number];
  data?: string;
  hora?: string;
  pessoas: string[];
  competencia?: string; // AAAA-MM nas recorrentes
  recorrencia?: { dia: number; desde: string; hora: string };
  entrega?: { mostrarNoCliente: boolean; link?: string; resumo?: string; arquivos: MidiaItem[] };
  historico?: { por: string; em: string; texto: string }[];
  arquivada?: boolean;
  concluidaEm?: string;
  executor?: "humano" | string; // id do agente quando um agente faz
}
export interface GrupoTarefa { nome: string; clienteId?: string; frequencia: "pontual" | "mensal"; cor: string }
export interface Pessoa { nome: string; email?: string }

export interface ItemCriativo {
  clienteId: string;
  titulo: string;
  tipo: "Ideia" | "Referência" | "Documento" | "Moodboard" | "Mural" | "Upload";
  tags?: string[];
  texto?: string;
  arquivos?: MidiaItem[];
  portal?: boolean; // liberado no portal do cliente
  url?: string;
  em?: string;
  usadoEmPost?: string;
}

export interface Arquivo {
  clienteId: string;
  nome: string;
  tipo?: string;
  tamanho?: number;
  pasta: string;
  portal?: boolean;
  em?: string;
  assetId?: string;
  /** Vídeo bruto guardado no espaço de vídeos (Cloudflare R2), fora do bucket "midias". */
  videoId?: string;
  url?: string;
  captacaoId?: string;
  /** Material de um post (fotos e trechos para a criação). */
  postId?: string | null;
  /** O que aparece na foto, visto uma vez só na escolha das fotos dos posts. */
  olhar?: { desc: string; qualidade?: "boa" | "regular" | "ruim"; em?: string };
  /** Movido à mão: não segue mais para a pasta do post. */
  pastaFixa?: boolean;
}

export interface Mensagem { clienteId: string; texto: string; por: string; porNome?: string; em: string; postId?: string }

export interface Briefing { clienteId: string; nicho?: string; contexto?: string; perguntas?: string; respostas?: string }

export interface PedidoVideo {
  clienteId: string;
  formato: string;
  enquadramento: "9:16" | "16:9" | "4:5" | "1:1";
  duracao?: string;
  postId?: string;
  clique?: string;
  referencia?: string;
  diretrizes: string[];
  direcionamento?: string;
  status: "Rascunho" | "Na fila" | "Editando" | "Em revisão" | "Aprovado";
  solicitadoPor?: string;
  anexos?: { brutos: MidiaItem[]; referencia: MidiaItem[]; imagens: MidiaItem[] };
  em?: string;
}

export interface KitVisual {
  clienteId: string;
  modo?: "Criar do zero" | "Evoluir identidade atual" | "Preservar identidade atual";
  /** Direcionamento salvo para o Designer (lido a cada pedido de kit). */
  direcionamento?: string;
  /** Material oficial já existente (logo, manual, kit antigo): o Designer analisa e preenche o kit. */
  arquivosMarca?: MidiaItem[];
  /** Referências: só direção, nunca cópia. Arquivos enviados e links colados. */
  refsArquivos?: MidiaItem[];
  refsLinks?: string[];
  referencias?: string; manter?: string; evitar?: string;
  essencia?: string; personalidade?: string; posicionamento?: string; tom?: string; linguagem?: string;
  cores?: { hex: string; nome?: string; proporcao?: number }[]; hierarquiaCores?: string;
  fontes?: { familia: string; pesos?: string; uso?: string; web?: string }[]; escala?: string;
  logoId?: string;
  /** De onde veio a logo. A criada pelo Designer só conclui a etapa 05 com o ok do cliente (`logoConfirmada`). */
  logoOrigem?: "enviada" | "criada"; logoConfirmada?: boolean;
  conceitoLogo?: string; versoes?: string; protecao?: string; tamanhoMin?: string;
  elementos?: string; fotografia?: string;
  grade?: string; alinhamento?: string; quebras?: string; modelos?: string;
  usosIncorretos?: string[]; observacoes?: string;
}

export interface Analise {
  clienteId: string;
  instagram?: string; perfil?: string; campanhas?: string; resultados?: string; complementos?: string;
  prints?: MidiaItem[];
  documento?: string; // texto gerado
  versao?: number;
  aprovada?: boolean;
  desatualizada?: boolean;
  em?: string;
  oferta?: Oferta;
  promessas?: Promessa[];
  /** A promessa que a equipe escolheu ao aprovar. */
  promessa?: string;
  /** A pesquisa usada nesta versão, para o arquivo ficar completo mesmo depois de um estudo novo. */
  pesquisa?: EstudoConcorrentes; pesquisaEm?: string;
  /** Quando o texto foi escrito (a aprovação pode vir depois). */
  escritaEm?: string;
}
export interface Oferta { descricao: string; trava?: string }
export interface Promessa { texto: string; por_que?: string }

/** Etapa 09: o perfil do Instagram montado pelos agentes. Mora em analises, id `<cliente>-perfil`. */
export interface PerfilMontado {
  nome?: string; bio: string;
  destaques: { nome: string; ideia?: string; capaId: string }[];
  /** Fictícios: só existem na projeção. */
  posts: { id: string; titulo: string; formato: string; ideia?: string }[];
  /** Cor atrás da logo na foto de perfil. */
  fundoLogo?: string; fotosDeBanco?: boolean; resumo?: string; checagens?: { regra: string; ok: boolean; nota?: string }[]; alerta?: boolean; em?: string; editado?: boolean;
}
export interface PerfilInstagram { clienteId: string; perfil?: boolean; atual?: PerfilMontado | null; anterior?: PerfilMontado | null }

/** Concorrente sugerido pelo Espião ou escrito pela equipe. */
export interface Concorrente { nome: string; instagram?: string; site?: string; cidade?: string; por_que?: string; citado?: boolean; fonte?: string }
interface ComFonte { texto: string; fonte: string }
export interface PostDestaque { link: string; tema: string; perfil?: string; data?: string; tipo?: string; curtidas?: number; comentarios?: number | null; visualizacoes?: number | null; vezes?: number; gancho?: string; por_que?: string; ideia?: string }
export interface EstudoConcorrentes {
  resumo?: string;
  concorrentes: { nome: string; instagram?: string; site?: string; promete: ComFonte[]; publica: ComFonte[]; funciona: ComFonte[]; anuncios: ComFonte[]; nao_encontrado: string[];
    /** Os que mais tiveram curtidas e comentários, entre os `posts_lidos`. `posts_normal` é a mediana do perfil. */
    posts?: PostDestaque[]; posts_lidos?: number; posts_normal?: number }[];
  mercado?: ComFonte[]; tendencias?: ComFonte[];
  espaco_livre: { texto: string; base?: string; fontes: string[] }[];
  mudou: ComFonte[];
  /** Posts que mais passaram do normal do próprio perfil. Sem números = achado só na busca. */
  conteudos?: PostDestaque[];
  referencias?: string[];
  avisos?: string[];
}
/** Um por cliente, na tabela de análises, com id "<cliente>-concorrentes". */
export interface Concorrencia {
  clienteId: string; concorrencia: true;
  confirmados?: Concorrente[]; confirmadosEm?: string;
  estudo?: EstudoConcorrentes; estudoEm?: string; alerta?: boolean; checagens?: { regra: string; ok: boolean; nota?: string }[];
}

export interface DataEstrategica { clienteId: string; ano: number; data: string; nome: string; ideia?: string }

// ---------- Base agente (tabelas relacionais) ----------
export type Autonomia = "sozinho" | "avisa" | "aprovar" | "sugere";
export const AUTONOMIA: { k: Autonomia; n: string; d: string }[] = [
  { k: "sozinho", n: "Faz sozinho", d: "Executa sem avisar" },
  { k: "avisa", n: "Faz e avisa", d: "Executa e registra na caixa" },
  { k: "aprovar", n: "Pede aprovação", d: "Para na fila até alguém decidir" },
  { k: "sugere", n: "Só sugere", d: "Nunca executa, apenas recomenda" },
];

export interface Agente {
  id: string;
  nome: string;
  funcao: string;
  descricao: string;
  ferramentas: string[];
  autonomia: Record<string, Autonomia>;
  modelo: string;
  ativo: boolean;
  limite_custo_mensal: number;
  prompt_sistema: string;
  cor: string;
}

export interface Execucao {
  id: string;
  agente_id: string;
  cliente_id: string | null;
  acao: string;
  gatilho: string;
  entrada: Record<string, unknown>;
  saida: Record<string, unknown> | null;
  status: "executando" | "concluida" | "erro" | "aguardando_aprovacao" | "cancelada";
  custo_usd: number;
  tokens_entrada: number;
  tokens_saida: number;
  duracao_ms: number | null;
  erro: string | null;
  criado_em: string;
}

export interface Aprovacao {
  id: string;
  execucao_id: string | null;
  agente_id: string;
  cliente_id: string | null;
  tipo: string;
  titulo: string;
  resumo: string | null;
  conteudo: Record<string, unknown>;
  status: "pendente" | "aprovado" | "ajuste" | "rejeitado";
  prioridade: "alta" | "normal" | "baixa";
  feedback: string | null;
  decidido_por: string | null;
  decidido_em: string | null;
  criado_em: string;
  checagens: { regra: string; ok: boolean; nota?: string }[] | null;
}

export interface Memoria {
  id: string;
  cliente_id: string;
  categoria: "posicionamento" | "publico" | "tom" | "oferta" | "regra" | "compliance" | "aprendizado" | "recusa";
  texto: string;
  fonte: "briefing" | "analise" | "feedback" | "manual" | "resultado" | "agente";
  ativo: boolean;
  criado_em: string;
}

export interface Automacao {
  id: string;
  nome: string;
  descricao: string;
  gatilho: { tipo: string; detalhe?: string; frequencia?: "mensal" | "semanal" | "diaria"; dia?: number; diaSemana?: number; hora?: string };
  passos: { agente_id: string; acao: string; autonomia: Autonomia }[];
  ativo: boolean;
  ultima_execucao: string | null;
  execucoes: number;
}


export interface Perfil { id: string; email: string; nome: string | null; papel: "admin" | "equipe" | "pendente" | "demonstracao"; suspenso: boolean; permissoes?: Record<string, string> | null; criado_em?: string; /** Só no próprio perfil: o que o banco libera do Financeiro (fin_acesso). */ financeiro?: "nao" | "ver" | "lancar" }
export type { Doc } from "./db";

export type StatusDemanda = "na_fila" | "em_producao" | "entregue" | "erro" | "aguardando_cota" | "aguardando_resposta" | "cancelada";
/** Pedido feito pela equipe a um especialista que roda no Mac. */
export interface Demanda {
  id: string;
  agente_id: string;
  cliente_id: string | null;
  tipo: string;
  titulo: string;
  instrucoes: string;
  entrada: Record<string, unknown>;
  prioridade: "alta" | "normal" | "baixa";
  status: StatusDemanda;
  tentativas: number;
  pego_por: string | null;
  pego_em: string | null;
  entregue_em: string | null;
  resultado: Record<string, unknown> | null;
  arquivos: unknown[];
  erro: string | null;
  aprovacao_id: string | null;
  /** Pedido feito ao Diretor de onde esta parte saiu. */
  origem_id?: string | null;
  /** Por que o Diretor mandou para este agente. */
  motivo?: string | null;
  criado_por: string | null;
  criado_em: string;
  atualizado_em: string;
}
export interface Batimento {
  chave_id: string; nome: string; visto_em: string;
  info: { especialistas?: string[]; aprendizados?: Record<string, { total: number; ultimos: string[] }>; gravacoes?: Record<string, { pasta: string; videos: number }>; [k: string]: unknown };
}
/** Mudança de habilidade proposta por um especialista; só o administrador aprova. */
export interface PropostaHabilidade {
  id: string; agente_id: string; habilidade: string; motivo: string;
  texto_atual: string | null; texto_novo: string; demanda_id: string | null;
  status: "pendente" | "aprovada" | "rejeitada" | "aplicada" | "erro";
  comentario: string | null; decidido_por: string | null; decidido_em: string | null;
  aplicada_em: string | null; erro: string | null; criado_em: string;
}
