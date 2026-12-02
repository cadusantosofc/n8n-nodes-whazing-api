import {
	IExecuteFunctions,
	IHookFunctions,
	ILoadOptionsFunctions,
	IDataObject,
	IHttpRequestOptions,
	IHttpRequestMethods,
} from 'n8n-workflow';

// IHttpRequestOptions não tem formData — extendemos localmente
type IHttpRequestOptionsWithFormData = IHttpRequestOptions & {
	formData?: IDataObject;
};

/**
 * Formata o número de telefone removendo caracteres não numéricos e,
 * quando necessário, adiciona o prefixo brasileiro 55.
 *
 * Regras (em ordem de prioridade):
 *  1. Se o valor contiver '@', é um JID/grupo/LID (ex.: '12036304123456@g.us',
 *     '12345@grupo', '12345@lid') — preserva intacto.
 *  2. Se o número original começa com '+', é explicitamente internacional —
 *     remove os caracteres não numéricos mas NÃO adiciona 55.
 *  3. Se o número limpo tem 12+ dígitos, o código de país já está presente —
 *     mantém como está.
 *  4. Se o número limpo tem 10 ou 11 dígitos sem '+', assume-se Brasil e
 *     adiciona o prefixo 55.
 *
 * Exemplos:
 *  '+1 (347) 878-5374'   → '13478785374'     (EUA — não adiciona 55)
 *  '+55 11 9 9999-9999'  → '5511999999999'   (BR com código — mantém)
 *  '11 9 9999-9999'      → '5511999999999'   (BR sem código — adiciona 55)
 *  '(11) 9999-9999'      → '551199999999'    (BR sem código — adiciona 55)
 *  '5511999999999'       → '5511999999999'   (BR já formatado — mantém)
 *  '+243 82 123 4567'    → '243821234567'    (DRC — não adiciona 55)
 *  '12036304123456@g.us' → '12036304123456@g.us' (Grupo/JID — mantém)
 */
export function formatPhoneNumber(number: string | number | null | undefined): string {
	const raw = String(number ?? '').trim();
	if (!raw) return '';

	// Preserva JIDs de grupos/WhatsApp/LID (@g.us, @grupo, @lid, @s.whatsapp.net)
	if (raw.includes('@')) return raw;

	// Guarda se o número original era explicitamente internacional ('+...')
	const isExplicitlyInternational = raw.startsWith('+');

	const cleaned = raw.replace(/\D/g, '');

	if (cleaned.length === 0) return '';

	// 12+ dígitos → código de país já presente, não modifica
	if (cleaned.length >= 12) return cleaned;

	// Veio com '+' → é internacional, não adiciona 55
	if (isExplicitlyInternational) return cleaned;

	// 10 ou 11 dígitos sem '+' → assume Brasil
	if (cleaned.length === 10 || cleaned.length === 11) {
		return '55' + cleaned;
	}

	return cleaned;
}

// ─────────────────────────────────────────────────────────────────────────────
// Tradução de erros HTTP para português
// ─────────────────────────────────────────────────────────────────────────────

interface IHttpError extends Error {
	response?: {
		data?: unknown;
		body?: unknown;
		status?: number;
		statusCode?: number;
	};
	cause?: {
		response?: {
			data?: unknown;
			body?: unknown;
			status?: number;
		};
		statusCode?: number;
	};
	statusCode?: number;
	httpCode?: number;
	data?: unknown;
}

/** Extrai código HTTP de mensagens no formato "status code 500". */
function extractStatusFromMessage(message: string): number | undefined {
	const match = message.match(/status\s+code\s+(\d{3})/i) || message.match(/\b([45]\d{2})\b/);
	const code = match ? parseInt(match[1], 10) : undefined;
	return code && code >= 400 && code < 600 ? code : undefined;
}

/** Extrai o corpo da resposta HTTP de diversas estruturas de erro do n8n. */
function extractResponseBody(err: unknown): IDataObject | undefined {
	const httpErr = err as IHttpError | undefined;
	const raw =
		httpErr?.response?.data         ||
		httpErr?.response?.body         ||
		httpErr?.cause?.response?.data  ||
		httpErr?.cause?.response?.body  ||
		httpErr?.data;
	if (!raw) return undefined;
	try {
		return typeof raw === 'string' ? (JSON.parse(raw) as IDataObject) : (raw as IDataObject);
	} catch {
		return undefined;
	}
}

/** Extrai o código de status HTTP de diversas estruturas de erro do n8n. */
function extractStatusCode(err: unknown): number | undefined {
	const httpErr = err as IHttpError | undefined;
	const code =
		httpErr?.statusCode              ||
		httpErr?.response?.statusCode    ||
		httpErr?.response?.status        ||
		httpErr?.cause?.statusCode       ||
		httpErr?.cause?.response?.status ||
		httpErr?.httpCode;
	if (Number(code) >= 400) return Number(code);
	return extractStatusFromMessage(String(httpErr?.message || ''));
}

/** Mapa de status HTTP → mensagem amigável em português. */
const HTTP_STATUS_MESSAGES: Record<number, string> = {
	400: 'Requisição inválida (400) — verifique os parâmetros enviados',
	401: 'Não autorizado (401) — token de autenticação inválido ou ausente',
	403: 'Acesso negado (403) — token sem permissão para esta operação',
	404: 'Recurso não encontrado (404) — verifique os IDs informados',
	408: 'Tempo limite de requisição (408) — servidor não respondeu a tempo',
	409: 'Conflito (409) — recurso já existe ou está em estado conflitante',
	422: 'Dados inválidos (422) — verifique os valores dos campos enviados',
	429: 'Limite de requisições atingido (429) — aguarde antes de tentar novamente',
	500: 'Erro interno no servidor Whazing (500) — tente novamente em instantes',
	502: 'Gateway inválido (502) — servidor Whazing pode estar reiniciando',
	503: 'Serviço indisponível (503) — servidor Whazing fora do ar',
	504: 'Timeout de gateway (504) — servidor demorou para responder',
};

/**
 * Tabela de tradução: substring da mensagem da API → mensagem em português.
 * As entradas são verificadas em ordem; a comparação ignora maiúsculas/minúsculas.
 */
const API_MESSAGE_TRANSLATIONS: Array<[string, string]> = [
	['session not found',       'Sessão do WhatsApp não encontrada — reconecte o canal no painel do Whazing'],
	['whatsapp session',        'Sessão do WhatsApp com problema — reconecte o canal no painel do Whazing'],
	['channel not connected',   'Canal não conectado — verifique a conexão WhatsApp no painel do Whazing'],
	['number not on whatsapp',  'Este número não está registrado no WhatsApp'],
	['invalid number',          'Número de telefone inválido — verifique o formato (ex: 5511999999999)'],
	['contact not found',       'Contato não encontrado — verifique o número ou o ID do contato'],
	['ticket not found',        'Ticket não encontrado — verifique o ID do ticket informado'],
	['ticket não encontrado',   'Ticket não encontrado — verifique o ID do ticket informado'],
	['ticket nao encontrado',   'Ticket não encontrado — verifique o ID do ticket informado'],
	['anotação não encontrada', 'Anotação não encontrada — verifique o ID da anotação informado'],
	['anotacao nao encontrada', 'Anotação não encontrada — verifique o ID da anotação informado'],
	['note not found',           'Anotação não encontrada — verifique o ID da anotação informado'],
	['message not sent',        'Mensagem não enviada — verifique se o número está ativo no WhatsApp'],
	['invalid token',           'Token inválido — verifique as credenciais do canal no Whazing'],
	['expired token',           'Token expirado — gere um novo token nas configurações do canal'],
	['internal server error',   'Erro interno no servidor Whazing — tente novamente em instantes'],
	['unauthorized',            'Não autorizado — verifique o token de autenticação'],
	['forbidden',               'Acesso negado — o token não tem permissão para esta operação'],
	['err_ig_comment_not_found', 'Comentário do Instagram não encontrado neste canal — verifique o ID informado'],
	['err_ig_private_reply_already_sent', 'A mensagem privada deste comentário já foi enviada anteriormente'],
	['err_ig_private_reply_window', 'Prazo de 7 dias expirado para enviar mensagem privada a este comentário'],
	['etiqueta não encontrada', 'Etiqueta não encontrada — verifique o ID informado'],
	['etiqueta nao encontrada', 'Etiqueta não encontrada — verifique o ID informado'],
	['err_no_tag_found',        'Etiqueta não encontrada ou não pertence à empresa do token — verifique o ID informado'],
	['tag not found',           'Etiqueta não encontrada — verifique o ID informado'],
	['etiqueta já existe',      'Já existe uma etiqueta com este nome nesta empresa (409)'],
	['etiqueta ja existe',      'Já existe uma etiqueta com este nome nesta empresa (409)'],
	['not found',               'Recurso não encontrado (404)'],
	['bad request',             'Requisição inválida — verifique os parâmetros enviados'],
	['too many requests',       'Muitas requisições — aguarde antes de tentar novamente (rate limit)'],
	['service unavailable',     'Serviço indisponível — o servidor Whazing pode estar fora do ar'],
	['gateway timeout',         'Tempo limite de resposta excedido — o servidor está demorando'],
	['item de checklist',       'Item de checklist não encontrado — verifique o ID informado'],
	['campo text é obrigatório', 'O texto do item de checklist é obrigatório'],
	['itemids deve ser',        'itemIds deve ser um array não vazio com os IDs na ordem desejada'],
	['catálogo não encontrado', 'Catálogo não encontrado — verifique o ID informado'],
	['produto não encontrado',  'Produto não encontrado — verifique o ID informado'],
	['coleção não encontrada',  'Coleção não encontrada — verifique o ID informado'],
	['link não encontrado',     'Link da vitrine não encontrado — verifique o ID informado'],
	['cobrança não encontrada', 'Cobrança não encontrada — verifique o ID informado'],
	['recorrência não encontrada', 'Recorrência não encontrada — verifique o ID informado'],
];

/**
 * Traduz um erro de API HTTP para uma mensagem amigável em português.
 * Tenta extrair o código de status e o body da resposta antes de
 * recorrer à mensagem original do erro.
 *
 * Exportada para que possa ser usada em testes unitários e em Whazing.node.ts.
 */
export function translateApiError(error: unknown): string {
	const err        = error as IHttpError | undefined;
	const statusCode = extractStatusCode(err);
	const body       = extractResponseBody(err);

	// Mensagem retornada pela API no body da resposta (error pode ser boolean)
	const apiErrorCode: string | undefined =
		body && typeof body.code === 'string' && body.code.trim() ? body.code.trim() : undefined;

	const apiRawMessage: string | undefined = (() => {
		if (!body) return undefined;
		for (const key of ['message', 'msg', 'detail', 'error']) {
			const val = body[key];
			if (typeof val === 'string' && val.trim()) return val;
		}
		return undefined;
	})();

	// 1ª tentativa: tradução pelo código estruturado ou mensagem do body da API
	if (apiErrorCode) {
		const lowerCode = apiErrorCode.toLowerCase();
		for (const [key, translation] of API_MESSAGE_TRANSLATIONS) {
			if (lowerCode.includes(key)) return translation;
		}
	}

	if (apiRawMessage) {
		const lower = apiRawMessage.toLowerCase();
		for (const [key, translation] of API_MESSAGE_TRANSLATIONS) {
			if (lower.includes(key)) return translation;
		}
		// Nenhuma tradução exata — combina status + mensagem original
		const statusLabel = statusCode
			? (HTTP_STATUS_MESSAGES[statusCode] ? `[${statusCode}] ` : `[HTTP ${statusCode}] `)
			: '';
		return `${statusLabel}Whazing API: ${apiRawMessage}`;
	}

	// 2ª tentativa: tradução pelo status HTTP
	if (statusCode && HTTP_STATUS_MESSAGES[statusCode]) {
		return HTTP_STATUS_MESSAGES[statusCode];
	}

	// 3ª tentativa: tradução pela mensagem de erro original
	const originalMessage = String(err?.message || 'Erro desconhecido');
	const lowerOriginal   = originalMessage.toLowerCase();
	for (const [key, translation] of API_MESSAGE_TRANSLATIONS) {
		if (lowerOriginal.includes(key)) return translation;
	}

	// Fallback: retorna mensagem original sem alteração
	return originalMessage;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers de requisição HTTP
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Faz requisições para a API principal do Whazing (por canal).
 * Autenticação via Bearer Token injetado automaticamente pelo n8n.
 * Erros HTTP são traduzidos para português e relançados preservando
 * o objeto `response` original (necessário para isNotFound() funcionar).
 */
export async function whazingApiRequest(
	this: IExecuteFunctions | ILoadOptionsFunctions | IHookFunctions,
	method: string,
	path: string,
	body: IDataObject = {},
	qs: IDataObject = {},
	_uri?: string,
	option: IDataObject = {},
	_unused?: unknown,
	formData?: IDataObject,
): Promise<IDataObject> {
	const credentials = await this.getCredentials('whazingApi');
	const finalBaseUrl = String(credentials.baseUrl ?? '').trim().replace(/\/+$/, '');

	const headers: IDataObject = formData ? {} : { 'Content-Type': 'application/json' };
	const options: IHttpRequestOptionsWithFormData = {
		headers,
		method: method as IHttpRequestMethods,
		url: `${finalBaseUrl}${path}`,
		json: true,
	};

	if (Object.keys(body).length > 0)  options.body     = body;
	if (Object.keys(qs).length > 0)    options.qs       = qs;
	if (formData) {
		options.formData = formData;
		options.json = false;
	}
	if (Object.keys(option).length > 0) Object.assign(options, option);

	try {
		const response = await this.helpers.httpRequestWithAuthentication.call(this, 'whazingApi', options);
		if (formData && typeof response === 'string') {
			try {
				const parsed = JSON.parse(response);
				if (parsed !== null && typeof parsed === 'object') {
					return parsed as IDataObject;
				}
			} catch {
				/* resposta não é JSON válido */
			}
			return { data: response };
		}
		return response;
	} catch (error) {
		const orig = error as IHttpError;
		// Cria novo erro com mensagem traduzida, mas preserva response/statusCode/cause
		// para que isNotFound() em Whazing.node.ts continue funcionando corretamente.
		const enriched = new Error(translateApiError(orig)) as IHttpError;
		if (orig?.response)   enriched.response   = orig.response;
		if (orig?.statusCode) enriched.statusCode = orig.statusCode;
		if (orig?.httpCode)   enriched.httpCode   = orig.httpCode;
		if (orig?.cause)      enriched.cause      = orig.cause;
		throw enriched;
	}
}

/**
 * Faz requisições para a API de Administração do Whazing (multi-tenant).
 * Usa adminToken diretamente — não passa pelo httpRequestWithAuthentication.
 * Erros HTTP são traduzidos para português antes de serem relançados.
 */
export async function adminApiRequest(
	this: IExecuteFunctions | ILoadOptionsFunctions | IHookFunctions,
	method: string,
	path: string,
	body: IDataObject = {},
	qs: IDataObject = {},
): Promise<IDataObject> {
	const credentials = await this.getCredentials('whazingApi');
	const adminUrl = String(credentials.adminUrl ?? '').trim();
	const adminApiId = String(credentials.adminApiId ?? '').trim();

	if (!adminUrl || !adminApiId) {
		throw new Error(
			'Admin API URL e Admin API ID são necessários. Configure nas credenciais.',
		);
	}

	let baseAdminUrl = adminUrl.replace(/\/+$/, '');
	if (path.startsWith('/external') && baseAdminUrl.includes('/external')) {
		baseAdminUrl = baseAdminUrl.split('/external')[0];
	}

	const finalUrl = path.startsWith('/external')
		? `${baseAdminUrl}${path}`
		: `${baseAdminUrl}/${adminApiId}${path}`;

	const options: IHttpRequestOptions = {
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${credentials.adminToken}`,
		},
		method: method as IHttpRequestMethods,
		url: finalUrl,
		json: true,
	};

	if (Object.keys(body).length > 0) options.body = body;
	if (Object.keys(qs).length > 0)   options.qs   = qs;

	try {
		return await this.helpers.httpRequest.call(this, options);
	} catch (error) {
		const orig = error as IHttpError;
		const enriched = new Error(translateApiError(orig)) as IHttpError;
		if (orig?.response)   enriched.response   = orig.response;
		if (orig?.statusCode) enriched.statusCode = orig.statusCode;
		if (orig?.httpCode)   enriched.httpCode   = orig.httpCode;
		if (orig?.cause)      enriched.cause      = orig.cause;
		throw enriched;
	}
}