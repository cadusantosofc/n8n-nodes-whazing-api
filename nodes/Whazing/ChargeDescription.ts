/* eslint-disable n8n-nodes-base/node-param-operation-option-action-miscased */
/* eslint-disable n8n-nodes-base/node-param-description-boolean-without-whether */
import { INodeProperties } from 'n8n-workflow';

export const chargeOperations: INodeProperties[] = [
	{
		displayName: 'Operação',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['charge'] } },
		options: [
			{ name: 'Cancelar Cobrança',             value: 'cancelCharge',          action: 'Cancelar cobrança' },
			{ name: 'Converter Orçamento',           value: 'convertQuote',          action: 'Converter orçamento em cobrança' },
			{ name: 'Criar Cobrança',                value: 'createCharge',          action: 'Criar cobrança ou orçamento' },
			{ name: 'Criar Recorrência',             value: 'createRecurrence',      action: 'Criar recorrência de cobrança' },
			{ name: 'Dar Baixa Manual',              value: 'settleCharge',          action: 'Dar baixa manual na cobrança' },
			{ name: 'Detalhar Cobrança',             value: 'getCharge',             action: 'Detalhar cobrança por ID' },
			{ name: 'Detalhar Recorrência',          value: 'getRecurrence',         action: 'Detalhar recorrência por ID' },
			{ name: 'Editar Cobrança',               value: 'updateCharge',          action: 'Editar cobrança' },
			{ name: 'Editar Recorrência',            value: 'updateRecurrence',      action: 'Editar recorrência' },
			{ name: 'Encerrar Recorrência',          value: 'finishRecurrence',      action: 'Encerrar recorrência definitivamente' },
			{ name: 'Enviar Aviso',                  value: 'sendChargeNotice',      action: 'Enviar aviso de cobrança' },
			{ name: 'Enviar Cobrança',               value: 'sendCharge',            action: 'Abrir e enviar cobrança pelo WhatsApp' },
			{ name: 'Gerar Link De Pagamento',       value: 'generatePaymentLink',   action: 'Gerar link público de pagamento' },
			{ name: 'Listar Cobranças',              value: 'listCharges',           action: 'Listar cobranças' },
			{ name: 'Listar Eventos Da Cobrança',    value: 'listChargeEvents',      action: 'Listar eventos da cobrança' },
			{ name: 'Listar Faturas Da Recorrência', value: 'listRecurrenceCharges', action: 'Listar faturas geradas pela recorrência' },
			{ name: 'Listar Formas De Pagamento',    value: 'listPaymentOptions',    action: 'Listar formas de pagamento habilitadas' },
			{ name: 'Listar Pagamentos Da Cobrança', value: 'listChargePayments',    action: 'Listar pagamentos da cobrança' },
			{ name: 'Listar Recorrências',           value: 'listRecurrences',       action: 'Listar recorrências' },
			{ name: 'Pausar Recorrência',            value: 'pauseRecurrence',       action: 'Pausar recorrência' },
			{ name: 'Prévia Do Aviso',               value: 'previewChargeNotice',   action: 'Consultar prévia do aviso de cobrança' },
			{ name: 'Reativar Recorrência',          value: 'resumeRecurrence',      action: 'Reativar recorrência' },
		],
		default: 'listCharges',
	},
];

export const chargeFields: INodeProperties[] = [
	// ── IDs principais ─────────────────────────────────────────
	{
		displayName: 'ID Da Cobrança',
		name: 'chargeId',
		type: 'string',
		required: true,
		displayOptions: {
			show: {
				resource: ['charge'],
				operation: [
					'getCharge',
					'updateCharge',
					'generatePaymentLink',
					'sendCharge',
					'settleCharge',
					'cancelCharge',
					'convertQuote',
					'listChargeEvents',
					'listChargePayments',
					'previewChargeNotice',
					'sendChargeNotice',
				],
			},
		},
		default: '',
		placeholder: '1',
		description: 'ID numérico da cobrança',
	},
	{
		displayName: 'ID Da Recorrência',
		name: 'recurrenceId',
		type: 'string',
		required: true,
		displayOptions: {
			show: {
				resource: ['charge'],
				operation: [
					'getRecurrence',
					'updateRecurrence',
					'listRecurrenceCharges',
					'pauseRecurrence',
					'resumeRecurrence',
					'finishRecurrence',
				],
			},
		},
		default: '',
		placeholder: '1',
		description: 'ID numérico da recorrência',
	},

	// ── Destinatário (Criar Cobrança / Recorrência) ────────────
	{
		displayName: 'ID Do Contato',
		name: 'chargeContactId',
		type: 'string',
		displayOptions: {
			show: { resource: ['charge'], operation: ['createCharge', 'createRecurrence'] },
		},
		default: '',
		placeholder: '1',
		description: 'ID numérico do contato. Na criação de cobrança, informe ID do Contato, Número ou ID do Ticket.',
	},
	{
		displayName: 'Número Do WhatsApp',
		name: 'chargeNumber',
		type: 'string',
		displayOptions: {
			show: { resource: ['charge'], operation: ['createCharge'] },
		},
		default: '',
		placeholder: '5511999999999',
		description: 'Número do WhatsApp do cliente (alternativa ao ID do Contato)',
	},
	{
		displayName: 'ID Do Ticket',
		name: 'chargeTicketId',
		type: 'string',
		displayOptions: {
			show: { resource: ['charge'], operation: ['createCharge'] },
		},
		default: '',
		placeholder: '123',
		description: 'ID do ticket de atendimento (alternativa ao ID do Contato ou Número)',
	},

	// ── Campos de Criar / Editar Cobrança ──────────────────────
	{
		displayName: 'Status Inicial',
		name: 'chargeStatus',
		type: 'options',
		displayOptions: {
			show: { resource: ['charge'], operation: ['createCharge'] },
		},
		options: [
			{ name: 'Rascunho (Draft)', value: 'draft' },
			{ name: 'Orçamento (Quote)', value: 'quote' },
		],
		default: 'draft',
		description: 'Tipo inicial da cobrança criada',
	},
	{
		displayName: 'Descrição',
		name: 'chargeDescription',
		type: 'string',
		displayOptions: {
			show: {
				resource: ['charge'],
				operation: ['createCharge', 'updateCharge', 'createRecurrence', 'updateRecurrence'],
			},
		},
		default: '',
		placeholder: 'Serviço de manutenção',
		description: 'Descrição geral da cobrança ou recorrência',
	},
	{
		displayName: 'Data De Vencimento',
		name: 'chargeDueDate',
		type: 'string',
		displayOptions: {
			show: {
				resource: ['charge'],
				operation: ['createCharge', 'updateCharge', 'convertQuote'],
			},
		},
		default: '',
		placeholder: '2026-11-10',
		description: 'Data de vencimento no formato AAAA-MM-DD',
	},
	{
		displayName: 'Validade Do Orçamento',
		name: 'chargeValidUntil',
		type: 'string',
		displayOptions: {
			show: { resource: ['charge'], operation: ['createCharge'] },
		},
		default: '',
		placeholder: '2026-11-05',
		description: 'Data de validade do orçamento no formato AAAA-MM-DD (opcional)',
	},
	{
		displayName: 'Observações Internas',
		name: 'chargeInternalNotes',
		type: 'string',
		typeOptions: { rows: 2 },
		displayOptions: {
			show: { resource: ['charge'], operation: ['createCharge', 'updateCharge'] },
		},
		default: '',
		placeholder: 'Cliente pediu boleto',
		description: 'Anotações internas visíveis apenas para a equipe',
	},
	{
		displayName: 'Desconto',
		name: 'chargeDiscount',
		type: 'number',
		displayOptions: {
			show: { resource: ['charge'], operation: ['updateCharge'] },
		},
		default: 0,
		description: 'Valor de desconto aplicado à cobrança (requer permissão de ajuste)',
	},
	{
		displayName: 'Acréscimo',
		name: 'chargeSurcharge',
		type: 'number',
		displayOptions: {
			show: { resource: ['charge'], operation: ['updateCharge'] },
		},
		default: 0,
		description: 'Valor de acréscimo aplicado à cobrança (requer permissão de ajuste)',
	},
	{
		displayName: 'Itens Da Cobrança',
		name: 'chargeItems',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Adicionar item',
		displayOptions: {
			show: {
				resource: ['charge'],
				operation: ['createCharge', 'updateCharge', 'createRecurrence', 'updateRecurrence'],
			},
		},
		default: {},
		description: 'Lista de itens da cobrança ou recorrência (o total é calculado no servidor)',
		options: [
			{
				name: 'itemValues',
				displayName: 'Item',
				values: [
					{
						displayName: 'Descrição',
						name: 'description',
						type: 'string',
						required: true,
						default: '',
						placeholder: 'Peça de reposição',
						description: 'Descrição do item ou serviço',
					},
					{
						displayName: 'Quantidade',
						name: 'quantity',
						type: 'number',
						required: true,
						default: 1,
						description: 'Quantidade do item',
					},
					{
						displayName: 'Valor Unitário',
						name: 'unitPrice',
						type: 'number',
						required: true,
						default: 0,
						placeholder: '150',
						description: 'Preço unitário do item',
					},
				],
			},
		],
	},

	// ── Formas de Pagamento / Enviar / Baixa / Cancelar ────────
	{
		displayName: 'Valor Base Total',
		name: 'baseTotal',
		type: 'string',
		displayOptions: {
			show: { resource: ['charge'], operation: ['listPaymentOptions'] },
		},
		default: '100.00',
		placeholder: '100.00',
		description: 'Valor base para simulação de acréscimos nas formas de pagamento habilitadas',
	},
	{
		displayName: 'Mensagem De Envio',
		name: 'chargeSendMessage',
		type: 'string',
		typeOptions: { rows: 2 },
		displayOptions: {
			show: { resource: ['charge'], operation: ['sendCharge'] },
		},
		default: 'Segue o link para pagamento.',
		description: 'Texto enviado junto com o link da cobrança no WhatsApp',
	},
	{
		displayName: 'Enviar Como Botão',
		name: 'chargeUseButton',
		type: 'boolean',
		displayOptions: {
			show: { resource: ['charge'], operation: ['sendCharge'] },
		},
		default: false,
		description: 'Se verdadeiro, tenta enviar a cobrança utilizando botão interativo',
	},
	{
		displayName: 'Data Do Pagamento',
		name: 'settlePaidAt',
		type: 'string',
		displayOptions: {
			show: { resource: ['charge'], operation: ['settleCharge'] },
		},
		default: '',
		placeholder: '2026-10-29',
		description: 'Data do pagamento no formato AAAA-MM-DD',
	},
	{
		displayName: 'Meio De Pagamento',
		name: 'settleMethod',
		type: 'string',
		displayOptions: {
			show: { resource: ['charge'], operation: ['settleCharge'] },
		},
		default: 'pix',
		placeholder: 'pix',
		description: 'Meio de pagamento utilizado na baixa manual (ex.: pix, dinheiro, boleto)',
	},
	{
		displayName: 'Observação Da Baixa',
		name: 'settleNote',
		type: 'string',
		displayOptions: {
			show: { resource: ['charge'], operation: ['settleCharge'] },
		},
		default: '',
		placeholder: 'Recebido por PIX manual',
		description: 'Observação opcional sobre o recebimento manual',
	},
	{
		displayName: 'Motivo Do Cancelamento',
		name: 'cancelReason',
		type: 'string',
		displayOptions: {
			show: { resource: ['charge'], operation: ['cancelCharge'] },
		},
		default: '',
		placeholder: 'Cliente desistiu',
		description: 'Motivo do cancelamento da cobrança',
	},

	// ── Avisos ─────────────────────────────────────────────────
	{
		displayName: 'Tipo De Aviso',
		name: 'noticeKind',
		type: 'options',
		displayOptions: {
			show: { resource: ['charge'], operation: ['previewChargeNotice', 'sendChargeNotice'] },
		},
		options: [
			{ name: 'Lembrete (Reminder)', value: 'reminder' },
			{ name: 'Vencida (Overdue)', value: 'overdue' },
			{ name: 'Confirmação (Paid)', value: 'paid' },
		],
		default: 'reminder',
		description: 'Tipo de aviso a pré-visualizar ou enviar',
	},

	// ── Recorrências ───────────────────────────────────────────
	{
		displayName: 'Frequência',
		name: 'recurrenceFrequency',
		type: 'options',
		required: true,
		displayOptions: {
			show: { resource: ['charge'], operation: ['createRecurrence', 'updateRecurrence'] },
		},
		options: [
			{ name: 'Anual', value: 'yearly' },
			{ name: 'Mensal', value: 'monthly' },
			{ name: 'Quinzenal', value: 'biweekly' },
			{ name: 'Semanal', value: 'weekly' },
			{ name: 'Semestral', value: 'semiannual' },
			{ name: 'Trimestral', value: 'quarterly' },
		],
		default: 'monthly',
		description: 'Periodicidade de geração das cobranças recorrentes',
	},
	{
		displayName: 'Data De Início',
		name: 'recurrenceStartDate',
		type: 'string',
		required: true,
		displayOptions: {
			show: { resource: ['charge'], operation: ['createRecurrence', 'updateRecurrence'] },
		},
		default: '',
		placeholder: '2026-11-01',
		description: 'Data de início da recorrência no formato AAAA-MM-DD',
	},
	{
		displayName: 'Dia De Vencimento',
		name: 'recurrenceDueDay',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 31 },
		displayOptions: {
			show: { resource: ['charge'], operation: ['createRecurrence', 'updateRecurrence'] },
		},
		default: 10,
		description: 'Dia do mês para vencimento das faturas geradas',
	},
	{
		displayName: 'Gerar Como',
		name: 'recurrenceGenerateAs',
		type: 'options',
		displayOptions: {
			show: { resource: ['charge'], operation: ['createRecurrence', 'updateRecurrence'] },
		},
		options: [
			{ name: 'Em Aberto (Open)', value: 'open' },
			{ name: 'Rascunho (Draft)', value: 'draft' },
		],
		default: 'open',
		description: 'Status inicial das cobranças geradas automaticamente pela recorrência',
	},

	// ── Filtros de Listagem de Cobranças / Recorrências ────────
	{
		displayName: 'Filtros',
		name: 'chargeFilters',
		type: 'collection',
		placeholder: 'Adicionar filtro',
		displayOptions: {
			show: {
				resource: ['charge'],
				operation: ['listCharges', 'listRecurrences', 'listRecurrenceCharges'],
			},
		},
		default: {},
		options: [
			{
				displayName: 'Data Final',
				name: 'to',
				type: 'string',
				displayOptions: { show: { '/operation': ['listCharges'] } },
				default: '',
				placeholder: '2026-10-31',
				description: 'Data final do filtro no formato AAAA-MM-DD',
			},
			{
				displayName: 'Data Inicial',
				name: 'from',
				type: 'string',
				displayOptions: { show: { '/operation': ['listCharges'] } },
				default: '',
				placeholder: '2026-10-01',
				description: 'Data inicial do filtro no formato AAAA-MM-DD',
			},
			{
				displayName: 'Excluir Orçamentos',
				name: 'excludeQuote',
				type: 'boolean',
				displayOptions: { show: { '/operation': ['listCharges'] } },
				default: false,
				description: 'Se verdadeiro, exclui orçamentos da listagem',
			},
			{
				displayName: 'ID Da Recorrência',
				name: 'recurrenceId',
				type: 'string',
				displayOptions: { show: { '/operation': ['listCharges'] } },
				default: '',
				description: 'Filtrar cobranças geradas por uma recorrência específica',
			},
			{
				displayName: 'ID Do Contato',
				name: 'contactId',
				type: 'string',
				displayOptions: { show: { '/operation': ['listCharges', 'listRecurrences'] } },
				default: '',
				description: 'Filtrar pelo ID numérico do contato (tem prioridade sobre o número)',
			},
			{
				displayName: 'ID Do Ticket',
				name: 'ticketId',
				type: 'string',
				displayOptions: { show: { '/operation': ['listCharges'] } },
				default: '',
				description: 'Filtrar pelo ID do ticket',
			},
			{
				displayName: 'ID Do Usuário Criador',
				name: 'createdByUserId',
				type: 'string',
				displayOptions: { show: { '/operation': ['listCharges'] } },
				default: '',
				description: 'Filtrar pelo ID do usuário que criou a cobrança',
			},
			{
				displayName: 'Itens Por Página',
				name: 'rowsPerPage',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 100 },
				default: 20,
				description: 'Quantidade de registros por página',
			},
			{
				displayName: 'Número Do WhatsApp',
				name: 'number',
				type: 'string',
				displayOptions: { show: { '/operation': ['listCharges', 'listRecurrences'] } },
				default: '',
				placeholder: '5511999999999',
				description: 'Filtrar pelo número de telefone do contato',
			},
			{
				displayName: 'Ordenar Decrescente',
				name: 'descending',
				type: 'boolean',
				displayOptions: { show: { '/operation': ['listCharges', 'listRecurrences'] } },
				default: true,
				description: 'Se verdadeiro, ordena do mais recente para o mais antigo',
			},
			{
				displayName: 'Ordenar Por',
				name: 'sortBy',
				type: 'string',
				displayOptions: { show: { '/operation': ['listCharges', 'listRecurrences'] } },
				default: 'createdAt',
				description: 'Campo utilizado para ordenação',
			},
			{
				displayName: 'Página',
				name: 'page',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 1,
				description: 'Número da página para paginação',
			},
			{
				displayName: 'Período Base',
				name: 'periodField',
				type: 'options',
				displayOptions: { show: { '/operation': ['listCharges'] } },
				options: [
					{ name: 'Data De Criação (CreatedAt)', value: 'createdAt' },
					{ name: 'Data De Vencimento (DueDate)', value: 'dueDate' },
					{ name: 'Data De Pagamento (PaidAt)', value: 'paidAt' },
				],
				default: 'createdAt',
				description: 'Campo de data utilizado nos filtros Data Inicial e Data Final',
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'string',
				displayOptions: { show: { '/operation': ['listCharges', 'listRecurrences'] } },
				default: '',
				placeholder: 'open',
				description: 'Filtrar por status (ex.: draft, quote, open, paid, overdue, canceled, active, paused)',
			},
		],
	},
];
