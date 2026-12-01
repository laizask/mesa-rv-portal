export interface EnvioItem {
  message_id: string;
  horario: string;
  data_iso: string;
  conta_cliente: string;
  nome_cliente: string;
  email_cliente: string;
  assunto: string;
  nome_assessor: string;
  assessores_individuais: string[];
  email_assessor: string;
  tags: string[];
  grupo_status: string;
  corpo_email?: string;
}

export interface FuturoItem {
  id: string;
  conta: string;
  ativo: string;
  cliente: string;
  quantidade: number;
  assessor: string;
  squad: string;
  vencimento: string;
  acao: 'aguardando' | 'rolar' | 'executar' | string;
  observacao: string;
}

export interface OpcaoItem {
  conta: string;
  cliente: string;
  ativo: string;
  quantidade: number;
  aai: string;
  tipo: string;
  moneyness: string;
  moneynessNum: number | null;
  vencimento: string;
  vencIso: string;
  squad: string;
  mesa?: string;
}
