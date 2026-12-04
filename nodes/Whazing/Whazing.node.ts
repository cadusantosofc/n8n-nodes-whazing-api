import {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IDataObject,
	JsonObject,
	NodeApiError,
	NodeOperationError,
	NodeConnectionTypes,
} from 'n8n-workflow';

import { whazingDescription } from './WhazingDescription';
import { executeCatalogOperation } from './CatalogHandlers';
import { executeChargeOperation } from './ChargeHandlers';
import { executeInstagramOperation } from './InstagramHandlers';
import { executeTagOperation } from './TagHandlers';
import {
	adminApiRequest,
	decodeBase64Input,
	downloadFileFromUrl,
	formatPhoneNumber,
	IMediaPart,
	resolveMediaDataUrl,
	whazingApiRequest,
} from './GenericFunctions';

function toTrimmedString(value: unknown): string {
	return String(value ?? '').trim();
}

// ─────────────────────────────────────────────────────────────────────────────
// Função standalone compartilhada por API Oficial e API PLUS.
// Não pode ser método privado da classe porque dentro do execute()
// o `this` é IExecuteFunctions, não a instância Whazing.
// ─────────────────────────────────────────────────────────────────────────────
async function handleApiMessage(
	ctx: IExecuteFunctions,
	opts: {
		i: number;
		number: string;
		ticketId: string;
		path: string;
		operation: string;
		getButtons:            () => IDataObject[];
		getSections:           () => IDataObject[];
		getDynamicButtons:     () => IDataObject[];
		getCarouselItems:      () => Promise<IDataObject[]>;
		getTemplateComponents: () => IDataObject[];
	},
): Promise<unknown> {
	const { i, number, ticketId, path, operation } = opts;

	const typeMap: Record<string, string> = {
		sendButtonOfficial:          'button',
		sendButtonImageOfficial:     'button',
		sendButtonPlus:              'button',
		sendList:                    'list',
		sendListPlus:                'list',
		sendLinkCta:                 'cta_url',
		sendLinkCtaPlus:             'cta_url',
		sendLinkImageOfficial:       'cta_url',
		sendLinkPlus:                'cta_url',
		requestLocation:             'location_request_message',
		requestLocationPlus:         'location_request_message',
		sendButtonDynamicPlus:       'dinamic_button',
		sendButtonDynamicImagePlus:  'dinamic_button',
		sendCarouselPlus:            'carousel_button',
		sendPixButtonPlus:           'pixbutton',
		sendRequestPaymentPlus:      'requestpayment',
		sendCarouselOfficial:        'carousel_button',
		sendTemplate:                'template',
		sendTemplateParams:          'template',
	};

	const contentType = typeMap[operation];
	const body: IDataObject = { contents: { type: contentType } as IDataObject };
	const contents = body.contents as IDataObject;

	// Destinatário
	if (ticketId) {
		body.ticketId = ticketId;
	} else if (number && number.length < 10 && !number.includes('@') && !isNaN(Number(number))) {
		body.ticketId = number;
	} else if (number) {
		body.number = number;
	}

	// Estrutura padrão body/header/footer para tipos interativos
	const interactiveTypes = ['button', 'list', 'cta_url', 'location_request_message'];
	// Operações que usam mídia no header (não têm campo headerText no UI)
	const mediaHeaderOps = [
		'sendButtonImageOfficial', 'sendButtonDynamicImagePlus',
		'sendLinkImageOfficial', 'sendLinkPlus', 'sendLinkCtaPlus', 'sendLinkCta', 'sendButtonPlus',
	];
	if (interactiveTypes.includes(contentType as string)) {
		contents.body = { text: ctx.getNodeParameter('body', i, '') as string };
		if (!mediaHeaderOps.includes(operation)) {
			const headerText = ctx.getNodeParameter('headerText', i, '') as string;
			if (headerText) contents.header = { type: 'text', text: headerText };
		}
		const footerText = ctx.getNodeParameter('footer', i, '') as string;
		if (footerText) contents.footer = { text: footerText };
	}

	// Header multimídia para button/cta_url (API Oficial e PLUS com header estruturado)
	const headerStructuredOps = [
		'sendButtonOfficial', 'sendButtonImageOfficial', 'sendButtonPlus', 'sendLinkImageOfficial',
		'sendLinkPlus', 'sendLinkCtaPlus', 'sendLinkCta',
	];
	if (headerStructuredOps.includes(operation)) {
		const mediaType = ctx.getNodeParameter('headerMediaType', i, 'image') as string;
		const mediaUrl  = ctx.getNodeParameter('headerMediaUrl',  i, '') as string;
		if (mediaUrl) {
			if (mediaType === 'video')         contents.header = { type: 'video',    video:    { link: mediaUrl } };
			else if (mediaType === 'document') contents.header = { type: 'document', document: { link: mediaUrl } };
			else                               contents.header = { type: 'image',    image:    { link: mediaUrl } };
		}
	}

	// Ação específica por operação
	if (operation === 'sendList' || operation === 'sendListPlus') {
		contents.action = {
			button:   ctx.getNodeParameter('buttonText', i, 'Ver opções') as string,
			sections: opts.getSections(),
		};

	} else if (operation === 'sendButtonOfficial' || operation === 'sendButtonPlus' || operation === 'sendButtonImageOfficial') {
		contents.action = { buttons: opts.getButtons() };

	} else if (operation === 'sendLinkPlus') {
		const url = toTrimmedString(ctx.getNodeParameter('url', i, ''));
		if (!url) throw new NodeOperationError(ctx.getNode(), 'A URL é obrigatória para enviar links via API Plus.', { itemIndex: i });
		contents.action = {
			name: 'cta_url',
			parameters: { display_text: ctx.getNodeParameter('buttonText', i, 'Ver Link') as string, url },
		};

	} else if (operation === 'sendLinkCta' || operation === 'sendLinkCtaPlus' || operation === 'sendLinkImageOfficial') {
		const url = toTrimmedString(ctx.getNodeParameter('linkUrl', i, ''));
		if (!url) throw new NodeOperationError(ctx.getNode(), 'A URL é obrigatória para enviar um CTA de link.', { itemIndex: i });
		contents.action = {
			name: 'cta_url',
			parameters: { display_text: ctx.getNodeParameter('linkDisplayText', i, 'Ver mais') as string, url },
		};

	} else if (contentType === 'location_request_message') {
		const bodyText = toTrimmedString(ctx.getNodeParameter('body', i, ''));
		if (!bodyText) throw new NodeOperationError(ctx.getNode(), 'A mensagem é obrigatória para solicitar localização.', { itemIndex: i });
		contents.action = { name: 'send_location' };

	} else if (operation === 'sendButtonDynamicPlus' || operation === 'sendButtonDynamicImagePlus') {
		contents.text = ctx.getNodeParameter('body', i, '') as string;
		const dFooter = ctx.getNodeParameter('footer', i, '') as string;
		if (dFooter) contents.footerText = dFooter;
		contents.choices = opts.getDynamicButtons();

		// dinamic_button: imagem vai em contents.imageUrl (não em header)
		if (operation === 'sendButtonDynamicImagePlus') {
			const mediaUrl = ctx.getNodeParameter('headerMediaUrl', i, '') as string;
			if (mediaUrl) contents.imageUrl = mediaUrl;
		}

	} else if (operation === 'sendCarouselPlus' || operation === 'sendCarouselOfficial') {
		contents.text  = ctx.getNodeParameter('body', i, '') as string;
		contents.items = await opts.getCarouselItems();

	} else if (operation === 'sendPixButtonPlus') {
		contents.pixKey  = toTrimmedString(ctx.getNodeParameter('pixKey',  i, ''));
		contents.pixName = toTrimmedString(ctx.getNodeParameter('pixName', i, ''));
		contents.pixType = toTrimmedString(ctx.getNodeParameter('pixType', i, ''));

	} else if (operation === 'sendRequestPaymentPlus') {
		const amount  = Number(ctx.getNodeParameter('amount',  i, 0)) || 0;
		const pixKey  = toTrimmedString(ctx.getNodeParameter('pixKey',  i, ''));
		const pixName = toTrimmedString(ctx.getNodeParameter('pixName', i, ''));
		const pixType = toTrimmedString(ctx.getNodeParameter('pixType', i, ''));

		if (amount <= 0) throw new NodeOperationError(ctx.getNode(), 'O valor do pagamento deve ser maior que zero.', { itemIndex: i });
		if (!pixKey)     throw new NodeOperationError(ctx.getNode(), 'A chave Pix é obrigatória.', { itemIndex: i });
		if (!pixName)    throw new NodeOperationError(ctx.getNode(), 'O nome do beneficiário Pix é obrigatório.', { itemIndex: i });
		if (!pixType)    throw new NodeOperationError(ctx.getNode(), 'O tipo de Pix é obrigatório.', { itemIndex: i });

		contents.amount   = amount;
		contents.text     = ctx.getNodeParameter('body',         i, '') as string;
		contents.pixKey   = pixKey;
		contents.pixName  = pixName;
		contents.pixType  = pixType;
		contents.title    = ctx.getNodeParameter('paymentTitle', i, '') as string;
		contents.itemName = ctx.getNodeParameter('itemName',     i, '') as string;
		const bCode = toTrimmedString(ctx.getNodeParameter('boletoCode', i, ''));
		if (bCode) contents.boletoCode = bCode;
		const footer = toTrimmedString(ctx.getNodeParameter('footer', i, ''));
		if (footer) contents.footer = footer;

	} else if (operation === 'sendTemplate' || operation === 'sendTemplateParams') {
		const components = operation === 'sendTemplate'
			? [{ type: 'body', parameters: [] }]
			: opts.getTemplateComponents();
		body.contents = {
			name:       ctx.getNodeParameter('templateName',  i, '') as string,
			language:   { code: ctx.getNodeParameter('languageCode', i, 'pt_BR') as string },
			components,
		};
	}

	// Limpa footer vazio e header texto vazio (requestpayment usa footer como string simples)
	if (
		contents.footer &&
		typeof contents.footer === 'object' &&
		!(contents.footer as IDataObject).text
	) {
		delete contents.footer;
	}
	if (contents.header) {
		const header = contents.header as IDataObject;
		if (header.type === 'text' && !header.text) delete contents.header;
	}

	// Destinatário obrigatório (number ou ticketId)
	if (!body.ticketId && !body.number) {
		throw new NodeOperationError(
			ctx.getNode(),
			'Informe o Número do WhatsApp ou o ID do Ticket como destinatário da mensagem.',
			{ itemIndex: i },
		);
	}

	return whazingApiRequest.call(ctx, 'POST', path, body);
}

/**
 * Detecta erro 404 de forma robusta.
 * O n8n encapsula erros HTTP num NodeOperationError antes de chegar aqui,
 * então error.statusCode e error.response ficam undefined.
 * Por isso checamos também o texto da mensagem.
 */
function isNotFound(error: unknown): boolean {
	const err = error as {
		response?: { status?: number; statusCode?: number };
		statusCode?: number;
		cause?: { response?: { status?: number }; statusCode?: number };
		httpCode?: number;
		message?: string;
	};
	const status =
		err?.response?.status    ||
		err?.response?.statusCode ||
		err?.statusCode           ||
		err?.cause?.response?.status ||
		err?.cause?.statusCode    ||
		err?.httpCode;
	if (Number(status) === 404) return true;

	const msg = String(err?.message || '').toLowerCase();
	return (
		msg.includes('404')                      ||
		msg.includes('not found')                ||
		msg.includes('could not be found')       ||
		msg.includes('resource you are requesting')
	);
}

/** Converte valor de ID para number quando numérico. */
function parseOptionalId(value: unknown): string | number | undefined {
	const trimmed = toTrimmedString(value);
	if (!trimmed) return undefined;
	return isNaN(Number(trimmed)) ? trimmed : Number(trimmed);
}

/** Parseia lista de IDs (vírgula, JSON array ou array nativo do n8n). */
function parseIdList(input: string | string[] | number[] | undefined): Array<string | number> | undefined {
	if (input === undefined) return undefined;
	if (Array.isArray(input)) return input;
	const trimmed = String(input).trim();
	if (trimmed === '') return [];
	if (trimmed.startsWith('[')) {
		try {
			const parsed = JSON.parse(trimmed);
			if (Array.isArray(parsed)) return parsed;
		} catch { /* usa fallback por vírgula */ }
	}
	return trimmed.split(',').map((t) => {
		const tr = t.trim();
		return isNaN(Number(tr)) ? tr : Number(tr);
	});
}

/** Normaliza campos de data para YYYY-MM-DD (formato esperado pela API). */
function formatDateParam(value: unknown): string {
	const s = toTrimmedString(value);
	return s.includes('T') ? s.split('T')[0] : s;
}

/** Aplica lista de IDs de etiquetas (labelIds) no body do Kanban. */
function applyKanbanLabelIds(
	body: IDataObject,
	tagsInput: string | string[] | number[] | undefined,
): void {
	if (tagsInput === undefined) return;
	const labelIds = parseIdList(tagsInput);
	if (labelIds !== undefined) body.labelIds = labelIds;
}

/** Mescla campos avançados opcionais no body de PUT /kanban/card/{id}. */
function applyKanbanAdvancedFields(body: IDataObject, advanced: IDataObject): void {
	if (advanced.description) body.description = advanced.description;

	const teamId = parseOptionalId(advanced.teamId as string);
	if (teamId !== undefined) body.teamId = teamId;

	const contactId = parseOptionalId(advanced.contactId as string);
	if (contactId !== undefined) body.contactId = contactId;

	const ticketId = parseOptionalId(advanced.ticketId as string);
	if (ticketId !== undefined) body.ticketId = ticketId;

	if (advanced.dealValue) body.dealValue = advanced.dealValue;
	if (advanced.startDate) body.startDate = formatDateParam(String(advanced.startDate));
	if (advanced.estimatedHours !== undefined && advanced.estimatedHours !== '') {
		body.estimatedHours = Number(advanced.estimatedHours);
	}
	if (advanced.loggedHours !== undefined && advanced.loggedHours !== '') {
		body.loggedHours = Number(advanced.loggedHours);
	}
	if (advanced.coverColor) body.coverColor = advanced.coverColor;
	if (advanced.coverImage !== undefined && advanced.coverImage !== '') {
		body.coverImage = advanced.coverImage;
	}

	const labelIds = parseIdList(advanced.labelIds as string);
	if (labelIds !== undefined && labelIds.length > 0) body.labelIds = labelIds;

	if (advanced.customFieldsJson && typeof advanced.customFieldsJson === 'object') {
		body.customFields = advanced.customFieldsJson;
	}
}

/**
 * Executa chamadas para os endpoints do Kanban Pro (/kanbanpro/*).
 *
 * Mapeamento de endpoints confirmado pelo Postman (API_WHAZING_NOVA):
 *   GET    /kanbanpro/boards
 *   GET    /kanbanpro/boards/{id}/columns
 *   GET    /kanbanpro/boards/{id}/cards        ?columnId=&priority=&search=&includeArchived=
 *   GET    /kanbanpro/cards/{id}               (plural: cards)
 *   GET    /kanbanpro/contact/{id}/cards
 *   POST   /kanbanpro/card                     (singular: card) — action: create_or_move | create_or_update | create_only
 *   PUT    /kanbanpro/card/{id}
 *   DELETE /kanbanpro/card/{id}                ?permanent=true
 *
 * O node internamente usa /kanban/* (prefixo legado) e esta função
 * converte automaticamente para /kanbanpro/* antes de chamar a API.
 * Se /kanbanpro retornar 404, faz fallback para /kanban (instalações legadas).
 */
async function kanbanApiRequest(
	ctx: IExecuteFunctions,
	method: string,
	path: string,
	body: IDataObject = {},
	qs: IDataObject = {},
): Promise<IDataObject> {
	// Converte /kanban/* → /kanbanpro/* (mantém /kanbanpro/* intacto se já vier assim)
	const pathKanbanPro = (path.startsWith('/kanban') && !path.startsWith('/kanbanpro'))
		? path.replace(/^\/kanban/, '/kanbanpro')
		: path;
	const pathKanbanLegacy = pathKanbanPro.replace(/^\/kanbanpro/, '/kanban');

	// 1ª tentativa: /kanbanpro (endpoint atual, confirmado em produção)
	let notFoundError: unknown;
	try {
		return await whazingApiRequest.call(ctx, method, pathKanbanPro, body, qs);
	} catch (err: unknown) {
		if (!isNotFound(err)) {
			throw new NodeApiError(ctx.getNode(), err as JsonObject);
		}
		notFoundError = err;
	}

	// 2ª tentativa: /kanban (fallback para instalações legadas)
	try {
		return await whazingApiRequest.call(ctx, method, pathKanbanLegacy, body, qs);
	} catch (err: unknown) {
		// Se o fallback também falhou com 404, relança o erro do /kanbanpro (mais informativo)
		if (isNotFound(err) && notFoundError) {
			throw new NodeApiError(ctx.getNode(), notFoundError as JsonObject);
		}
		throw new NodeApiError(ctx.getNode(), err as JsonObject);
	}
}

// ─────────────────────────────────────────────────────────────────────────────
// Node principal
// ─────────────────────────────────────────────────────────────────────────────
export class Whazing implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Whazing',
		name: 'whazing',
		icon: 'file:whazing.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Integração completa com a API Whazing',
		defaults: { name: 'Whazing' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: 'whazingApi', required: true }],
		properties: whazingDescription,
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i, '') as string;
				const operation = this.getNodeParameter('operation', i, '') as string;

				if (!resource) {
					throw new NodeOperationError(this.getNode(), 'O parâmetro "resource" não foi encontrado. Verifique a configuração do node.', { itemIndex: i });
				}
				if (!operation) {
					throw new NodeOperationError(this.getNode(), `O parâmetro "operation" não foi encontrado para o recurso "${resource}". Verifique se a operação está selecionada corretamente.`, { itemIndex: i });
				}

				let responseData: unknown;

				const rawNumber = this.getNodeParameter('number', i, '') as string | number;
				const number = formatPhoneNumber(rawNumber);

				const ticketId = toTrimmedString(this.getNodeParameter('ticketId', i, ''));

				// -----------------------------------------------------------
				// Helpers para montar payloads complexos
				// -----------------------------------------------------------
				const getButtons = () => {
					const col = this.getNodeParameter('buttons', i, { buttonValues: [] }) as IDataObject;
					return ((col.buttonValues as IDataObject[]) || []).map((btn) => ({
						type: 'reply',
						reply: { id: (btn.id as string) || (btn.text as string), title: btn.text as string },
					}));
				};

				const getSections = () => {
					const col = this.getNodeParameter('sections', i, { sectionValues: [] }) as IDataObject;
					return ((col.sectionValues as IDataObject[]) || []).map((section) => ({
						title: section.title as string,
						rows: ((section.rows as IDataObject)?.rowValues as IDataObject[] || []).map((row) => ({
							id: row.id as string, title: row.title as string, description: row.description as string,
						})),
					}));
				};

				const getDynamicButtons = () => {
					const col = this.getNodeParameter('dynamicButtons', i, { buttonValues: [] }) as IDataObject;
					return ((col.buttonValues as IDataObject[]) || []).map((btn) => {
						const mapped: IDataObject = { displayText: btn.displayText as string, id: btn.btnType === 'reply' ? btn.value as string : '', type: btn.btnType as string };
						if (btn.btnType === 'copy') mapped.copyText    = btn.value as string;
						if (btn.btnType === 'call') mapped.phoneNumber = btn.value as string;
						if (btn.btnType === 'url')  mapped.url         = btn.value as string;
							return mapped;
					});
				};

				const getCarouselItems = async (): Promise<IDataObject[]> => {
					const col = this.getNodeParameter('carouselItems', i, { itemValues: [] }) as IDataObject;
					const rawItems = (col.itemValues as IDataObject[]) || [];
					const resolved: IDataObject[] = [];
					for (const item of rawItems) {
						const choices = (((item.buttons as IDataObject)?.buttonValues as IDataObject[]) || []).map((btn) => {
							const type = toTrimmedString(btn.itemBtnType);
							const val = String(btn.value ?? '');
							const b: IDataObject = {
								displayText: String(btn.displayText ?? ''),
								type,
							};
							if (type === 'reply') b.id = val;
							else if (type === 'url') b.url = val;
							else if (type === 'call') b.phoneNumber = val;
							else if (type === 'copy') b.copyText = val;
							return b;
						});
						const image = await resolveMediaDataUrl(this, i, {
							source: toTrimmedString(item.imageSource || 'base64'),
							base64: String(item.image ?? ''),
							url: String(item.imageUrl ?? ''),
							binaryPropertyName: String(item.binaryPropertyName ?? 'data'),
						});
						resolved.push({ text: String(item.text ?? ''), image, choices });
					}
					return resolved;
				};

				const getTemplateComponents = () => {
					const raw = this.getNodeParameter('templateComponents', i, { componentValues: [] }) as IDataObject;
					return ((raw.componentValues as IDataObject[]) || []).map((comp) => {
						const component: IDataObject = { type: comp.componentType as string, parameters: [] };
						if (comp.componentType === 'button') {
							component.sub_type = comp.sub_type as string;
							component.index    = String(comp.index);
						}
						const paramsRaw = (comp.parameters as IDataObject) || { parameterValues: [] };
						component.parameters = ((paramsRaw.parameterValues as IDataObject[]) || []).map((param) => {
							if (param.parameterType === 'text') {
								const pObj: IDataObject = { type: 'text', text: String(param.text ?? '') };
								const paramName = toTrimmedString(param.parameter_name);
								if (paramName) pObj.parameter_name = paramName;
								return pObj;
							}
							if (param.parameterType === 'image')
								return { type: 'image', image: { link: param.link as string } };
							return param;
						});
						return component;
					});
				};

				const getScheduleTemplateComponents = () => {
					const raw = this.getNodeParameter('scheduleTemplateComponents', i, { componentValues: [] }) as IDataObject;
					return ((raw.componentValues as IDataObject[]) || []).map((comp) => {
						const component: IDataObject = { type: comp.componentType as string, parameters: [] };
						if (comp.componentType === 'button') {
							component.sub_type = comp.sub_type as string;
							component.index    = String(comp.index);
						}
						const paramsRaw = (comp.parameters as IDataObject) || { parameterValues: [] };
						component.parameters = ((paramsRaw.parameterValues as IDataObject[]) || []).map((param) => {
							if (param.parameterType === 'text') {
								const pObj: IDataObject = { type: 'text', text: String(param.text ?? '') };
								const paramName = toTrimmedString(param.parameter_name);
								if (paramName) pObj.parameter_name = paramName;
								return pObj;
							}
							if (param.parameterType === 'image')
								return { type: 'image', image: { link: param.link as string } };
							return param;
						});
						return component;
					});
				};

				const getScheduleChoices = () => {
					const col = this.getNodeParameter('scheduleChoices', i, { choiceValues: [] }) as IDataObject;
					return ((col.choiceValues as IDataObject[]) || []).map((choice) => ({
						id: choice.id as string, title: choice.title as string,
					}));
				};

				// ===========================================================
				// RECURSO: Mensagens
				// ===========================================================
				if (resource === 'msgBaileys') {

					if (operation === 'sendText') {
						// Postman: ticketId e number são mutuamente exclusivos — não enviar os dois
						const body: IDataObject = {
							body:        this.getNodeParameter('body',        i, '') as string,
							externalKey: this.getNodeParameter('externalKey', i, '') as string,
						};
						const telegramThreadId = String(this.getNodeParameter('telegramThreadId', i, '') ?? '').trim();
						if (telegramThreadId) body.telegramThreadId = telegramThreadId;
						if (ticketId) {
							body.ticketId = ticketId;
						} else if (number) {
							body.number = number;
						} else {
							throw new NodeOperationError(
								this.getNode(),
								'Informe o Número do WhatsApp ou o ID do Ticket para enviar a mensagem.',
								{ itemIndex: i },
							);
						}
						responseData = await whazingApiRequest.call(this, 'POST', '', body);

					} else if (operation === 'sendFile') {
						const sendMethod = this.getNodeParameter('sendMethod', i, 'url') as string;
						const externalKey = toTrimmedString(this.getNodeParameter('externalKey', i, ''));
						const telegramThreadId = toTrimmedString(this.getNodeParameter('telegramThreadId', i, ''));
						const commonBody: IDataObject = {
							body:        this.getNodeParameter('body', i, '') as string,
							externalKey: externalKey ? externalKey : `n8n-${Date.now()}`,
						};
						if (telegramThreadId) commonBody.telegramThreadId = telegramThreadId;
						if (ticketId) {
							commonBody.ticketId = ticketId;
						} else if (number) {
							commonBody.number = number;
						} else {
							throw new NodeOperationError(
								this.getNode(),
								'Informe o Número do WhatsApp ou o ID do Ticket para enviar o arquivo.',
								{ itemIndex: i },
							);
						}

							if (sendMethod === 'url') {
								const mediaUrl = toTrimmedString(this.getNodeParameter('mediaUrl', i, ''));
								if (!mediaUrl) {
									throw new NodeOperationError(this.getNode(), 'A URL do arquivo é obrigatória.', { itemIndex: i });
								}
								commonBody.mediaUrl = mediaUrl;
								responseData = await whazingApiRequest.call(this, 'POST', '', commonBody);
							} else if (sendMethod === 'base64') {
								const mediaBase64 = toTrimmedString(this.getNodeParameter('mediaBase64', i, ''));
								const fileName = toTrimmedString(this.getNodeParameter('fileName', i, ''));
								if (!mediaBase64 || !fileName) {
									throw new NodeOperationError(this.getNode(), 'Base64 e Nome do Arquivo são obrigatórios.', { itemIndex: i });
								}
								commonBody.mediaMessage = {
									mediaType: this.getNodeParameter('mediaType', i, 'image') as string,
									fileName,
									media: mediaBase64,
								};
								responseData = await whazingApiRequest.call(this, 'POST', '', commonBody);
							} else {
								const binaryPropertyName = this.getNodeParameter('binaryPropertyName', i, 'data') as string;
								const binaryData = this.helpers.assertBinaryData(i, binaryPropertyName);
								const formData: IDataObject = {
									...commonBody,
									media: {
										value: await this.helpers.getBinaryDataBuffer(i, binaryPropertyName),
										options: {
											filename: binaryData.fileName || 'arquivo.pdf',
											contentType: binaryData.mimeType || 'application/octet-stream',
										},
									},
								};
								responseData = await whazingApiRequest.call(
									this,
									'POST',
									'',
									{},
									{},
									undefined,
									undefined,
									undefined,
									formData,
								);
							}

						} else if (operation === 'sendContact') {
						const contactPhone = formatPhoneNumber(
							this.getNodeParameter('contactTelephone', i, '') as string,
						);
						const contactBody: IDataObject = {
							contents: {
								type:        'contact',
								displayName: this.getNodeParameter('contactDisplayName', i, '') as string,
								telephone:   contactPhone,
							},
						};
						if (ticketId) {
							contactBody.ticketId = ticketId;
						} else if (number) {
							contactBody.number = number;
						} else {
							throw new NodeOperationError(
								this.getNode(),
								'Informe o Número do WhatsApp ou o ID do Ticket para enviar o contato.',
								{ itemIndex: i },
							);
						}
						responseData = await whazingApiRequest.call(this, 'POST', '/sendcontact', contactBody);

					} else if (operation === 'sendButton') {
						// Postman: ticketId e number são mutuamente exclusivos
						const btnContents: IDataObject = {
							type:   'button',
							body:   { text: this.getNodeParameter('body', i, '') as string },
							action: { buttons: getButtons() },
						};
						const footer = this.getNodeParameter('footer', i, '') as string;
						if (footer) btnContents.footer = { text: footer };
						const headerText = this.getNodeParameter('headerText', i, '') as string;
						if (headerText) btnContents.header = { type: 'text', text: headerText };

						const body: IDataObject = { contents: btnContents };
						if (ticketId) {
							body.ticketId = ticketId;
						} else if (number) {
							body.number = number;
						} else {
							throw new NodeOperationError(
								this.getNode(),
								'Informe o Número do WhatsApp ou o ID do Ticket para enviar o botão.',
								{ itemIndex: i },
							);
						}
						responseData = await whazingApiRequest.call(this, 'POST', '/apioficial', body);

					} else if (operation === 'sendSticker') {
						const stickerMethod = toTrimmedString(this.getNodeParameter('stickerSendMethod', i, 'binary')) || 'binary';
						let mediaPart: IMediaPart;
						if (stickerMethod === 'url') {
							const url = toTrimmedString(this.getNodeParameter('stickerMediaUrl', i, ''));
							const downloaded = await downloadFileFromUrl(this, url, 'sticker.webp', 'image/webp');
							mediaPart = {
								value: downloaded.buffer,
								options: { filename: downloaded.fileName, contentType: downloaded.contentType },
							};
						} else if (stickerMethod === 'base64') {
							const b64 = toTrimmedString(this.getNodeParameter('stickerMediaBase64', i, ''));
							const decoded = decodeBase64Input(b64, 'image/webp', 'sticker.webp');
							mediaPart = {
								value: decoded.buffer,
								options: { filename: decoded.fileName, contentType: decoded.contentType },
							};
						} else {
							const binaryPropertyName = toTrimmedString(this.getNodeParameter('binaryPropertyName', i, 'data')) || 'data';
							const binaryData = this.helpers.assertBinaryData(i, binaryPropertyName);
							mediaPart = {
								value: await this.helpers.getBinaryDataBuffer(i, binaryPropertyName),
								options: {
									filename: binaryData.fileName || 'sticker.webp',
									contentType: binaryData.mimeType || 'image/webp',
								},
							};
						}
						// Postman: ticketId e number são mutuamente exclusivos também no form-data
						const formData: IDataObject = {
							body:        'sticker',
							sticker:     'true',
							externalKey: toTrimmedString(this.getNodeParameter('externalKey', i, '')),
							media:       mediaPart,
						};
						if (ticketId) {
							formData.ticketId = ticketId;
						} else if (number) {
							formData.number = number;
						} else {
							throw new NodeOperationError(
								this.getNode(),
								'Informe o Número do WhatsApp ou o ID do Ticket para enviar o sticker.',
								{ itemIndex: i },
							);
						}
						responseData = await whazingApiRequest.call(this, 'POST', '', {}, {}, undefined, {}, undefined, formData);

					} else if (operation === 'sendLocation') {
						// Postman: ticketId e number são mutuamente exclusivos
						const locationBody: IDataObject = {
							contents: {
								type:      'location',
								latitude:  Number(this.getNodeParameter('latitude',     i, 0)),
								longitude: Number(this.getNodeParameter('longitude',    i, 0)),
								name:      this.getNodeParameter('locationName', i, '') as string,
								address:   this.getNodeParameter('address',      i, '') as string,
							},
						};
						if (ticketId) {
							locationBody.ticketId = ticketId;
						} else if (number) {
							locationBody.number = number;
						} else {
							throw new NodeOperationError(
								this.getNode(),
								'Informe o Número do WhatsApp ou o ID do Ticket para enviar a localização.',
								{ itemIndex: i },
							);
						}
						responseData = await whazingApiRequest.call(this, 'POST', '/location', locationBody);

					} else if (operation === 'sendParams' || operation === 'sendParamsGroup') {
						const credentials = await this.getCredentials('whazingApi');
						// Postman: ticketId e number são mutuamente exclusivos nos query params
						const qs: IDataObject = {
							body:        this.getNodeParameter('body',        i, '') as string,
							externalKey: this.getNodeParameter('externalKey', i, '') as string,
							bearertoken: credentials.apiToken || '',
						};
						if (ticketId) {
							qs.ticketId = ticketId;
						} else if (number) {
							qs.number = number;
						} else {
							throw new NodeOperationError(
								this.getNode(),
								'Informe o Número do WhatsApp ou o ID do Ticket para enviar via parâmetros.',
								{ itemIndex: i },
							);
						}
						responseData = await whazingApiRequest.call(this, 'GET', '/params', {}, qs);
					} else {
						throw new NodeOperationError(
							this.getNode(),
							`Operação "${operation}" não reconhecida para o recurso "${resource}".`,
							{ itemIndex: i },
						);
					}

				} else if (resource === 'msgOfficial') {
					responseData = await handleApiMessage(this, {
						i, number, ticketId, path: '/apioficial', operation,
						getButtons, getSections, getTemplateComponents,
						getDynamicButtons, getCarouselItems,
					});

				} else if (resource === 'msgPlus') {
					const plusPathMap: Record<string, string> = {
						sendRequestPaymentPlus: '/requestpayment',
						sendPixButtonPlus:      '/pixbutton',
					};
					const path = plusPathMap[operation] ?? '/apiplus';
					responseData = await handleApiMessage(this, {
						i, number, ticketId, path, operation,
						getButtons, getSections, getTemplateComponents,
						getDynamicButtons, getCarouselItems,
					});

				// ===========================================================
				// RECURSO: Contatos
				// ===========================================================
				} else if (resource === 'contact') {

					if (operation === 'create' || operation === 'update') {
						const extraInfoCollection = this.getNodeParameter('extraInfo', i, { extraInfoValues: [] }) as IDataObject;
						const extraInfo = ((extraInfoCollection.extraInfoValues as IDataObject[]) || []).map((info) => ({
							name: info.name as string, value: info.value as string,
						}));
						const body: IDataObject = {
							name:            this.getNodeParameter('contactName',     i, '') as string,
							email:           this.getNodeParameter('email',           i, '') as string,
							commentary:      this.getNodeParameter('commentary',      i, '') as string,
							deadline:        this.getNodeParameter('deadline',        i, '') as string,
							kanbanPrice:     this.getNodeParameter('kanbanPrice',     i, '') as string,
							disableBot:      this.getNodeParameter('disableBot',      i, false) as boolean,
							disableCampaign: this.getNodeParameter('disableCampaign', i, false) as boolean,
							disableKanban:   this.getNodeParameter('disableKanban',   i, false) as boolean,
							ignore:          this.getNodeParameter('ignore',          i, false) as boolean,
							extraInfo,
							wallets: [],
						};
						const contactIdInput = this.getNodeParameter('contactId', i, '') as string;
						if (contactIdInput) body.contactId = contactIdInput;
						if (ticketId)       body.ticketId  = ticketId;
						if (number)         body.number    = number;
						responseData = await whazingApiRequest.call(this, 'POST', operation === 'create' ? '/createcontact' : '/updatecontact', body);

					} else if (operation === 'get') {
						const contactIdInput = toTrimmedString(this.getNodeParameter('contactId', i, ''));
						if (!contactIdInput && !number) {
							throw new NodeOperationError(this.getNode(), 'Informe o ID do Contato ou o Número do WhatsApp para consultar o contato.', { itemIndex: i });
						}
						const body: IDataObject = {};
						if (contactIdInput) body.contactId = contactIdInput;
						else               body.number    = number;
						responseData = await whazingApiRequest.call(this, 'POST', '/contact', body);

					} else if (operation === 'getLastTicket') {
						// Código de compatibilidade — operação removida da UI mas mantida por segurança
						const numInt = isNaN(Number(number)) ? number : Number(number);
						responseData = await whazingApiRequest.call(this, 'POST', '/showticket', { number: numInt });

					} else if (operation === 'validateNumber') {
						responseData = await whazingApiRequest.call(this, 'POST', '/valid-whatsapp-number', { number });

					} else if (operation === 'setCrm' || operation === 'setFollowup' || operation === 'setTags') {
						const body: IDataObject = {};
						const contactIdInput = toTrimmedString(this.getNodeParameter('contactId', i, ''));
						if (contactIdInput) body.contactId = isNaN(Number(contactIdInput)) ? contactIdInput : Number(contactIdInput);
						else if (ticketId)  body.ticketId  = isNaN(Number(ticketId)) ? ticketId : Number(ticketId);
						else if (number)    body.number    = number;
						else {
							throw new NodeOperationError(
								this.getNode(),
								'Informe o ID do Contato, o ID do Ticket ou o Número do WhatsApp.',
								{ itemIndex: i },
							);
						}

						const val = this.getNodeParameter('valueId', i, '');
						if (operation === 'setCrm' || operation === 'setFollowup') {
							const valStr = toTrimmedString(val);
							if (valStr === '' || isNaN(Number(valStr))) {
								throw new NodeOperationError(
									this.getNode(),
									operation === 'setCrm'
										? 'Informe o ID numérico da etapa do CRM (ou 0 para remover).'
										: 'Informe o ID numérico do Follow-Up (ou 0 para remover).',
									{ itemIndex: i },
								);
							}
							if (operation === 'setCrm') body.crm = Number(valStr);
							else body.followup = Number(valStr);
						} else {
							if (Array.isArray(val)) {
								body.tags = val.map((t) => (isNaN(Number(t)) ? t : Number(t)));
							} else if (typeof val === 'string') {
								const trimmed = val.trim();
								if (trimmed === '') {
									body.tags = [];
								} else {
									body.tags = trimmed.split(',').map((t) => {
										const tr = t.trim();
										return isNaN(Number(tr)) ? tr : Number(tr);
									});
								}
							} else if (val !== undefined && val !== null) {
								body.tags = isNaN(Number(val)) ? val : Number(val);
							}
						}

						const pathMap: Record<string, string> = {
							setCrm: '/updatecrm', setFollowup: '/updatefollowup', setTags: '/updatetag',
						};
						responseData = await whazingApiRequest.call(this, 'POST', pathMap[operation], body);

					} else if (operation === 'listCrmLanes') {
						responseData = await whazingApiRequest.call(this, 'GET', '/crm');

					} else if (operation.startsWith('listBy')) {
						const val  = toTrimmedString(this.getNodeParameter('valueId', i, ''));
						const type = operation.replace('listBy', '').toLowerCase();
						responseData = await whazingApiRequest.call(this, 'GET', `/contacts/${type}/${val}`);

					} else {
						throw new NodeOperationError(
							this.getNode(),
							`Operação "${operation}" não reconhecida para o recurso "${resource}".`,
							{ itemIndex: i },
						);
					}

				// ===========================================================
				// RECURSO: Tickets
				// ===========================================================
				} else if (resource === 'ticket') {
					// Operações que consultam por número exigem que ele seja informado
					const numberRequiredOps = ['create', 'showTicket', 'showTicketChatBot', 'getAll'];
					if (numberRequiredOps.includes(operation) && !number) {
						throw new NodeOperationError(this.getNode(), 'O número do WhatsApp é obrigatório para esta operação. Preencha o campo "Número Do WhatsApp".', { itemIndex: i });
					}
					const numInt = isNaN(Number(number)) ? number : Number(number);

					if (operation === 'create') {
						const body: IDataObject = { number: numInt, status: this.getNodeParameter('status', i, 'pending') };
						const queueId = this.getNodeParameter('queueId', i, '') as string;
						const userId  = this.getNodeParameter('userId',  i, '') as string;
						if (queueId) body.queueId = Number(queueId);
						if (userId)  body.userId  = Number(userId);
						responseData = await whazingApiRequest.call(this, 'POST', '/createticket', body);

					} else if (operation === 'showTicket') {
						responseData = await whazingApiRequest.call(this, 'POST', '/showticket', { number: numInt });

					} else if (operation === 'showTicketChatBot') {
						responseData = await whazingApiRequest.call(this, 'POST', '/showticketchatbot', { number: numInt });

					} else if (operation === 'getAll') {
						responseData = await whazingApiRequest.call(this, 'POST', '/showallticket', { number: numInt });

					} else if (operation === 'updateInfo') {
						const ticketIdInput = this.getNodeParameter('ticketId', i, '') as string;
						const body: IDataObject = { ticketId: Number(ticketIdInput) };
						const status = this.getNodeParameter('status', i, '') as string;
						if (status) body.status = status;
						const queueId = this.getNodeParameter('queueId', i, '') as string;
						const userId  = this.getNodeParameter('userId',  i, '') as string;
						if (queueId) body.queueId = Number(queueId);
						if (userId)  body.userId  = Number(userId);
						responseData = await whazingApiRequest.call(this, 'POST', '/updateticketinfo', body);

					} else if (operation === 'setQueue') {
						const ticketIdInput = this.getNodeParameter('ticketId', i, '') as string;
						responseData = await whazingApiRequest.call(this, 'POST', '/updatequeue', {
							ticketId: Number(ticketIdInput),
							queueId:  Number(this.getNodeParameter('queueId', i, '')),
						});

					} else if (operation === 'setChatBot') {
						const ticketIdInput = toTrimmedString(this.getNodeParameter('ticketId', i, ''));
						const enableChatbot = this.getNodeParameter('enableChatbot', i, true) as boolean;
						const body: IDataObject = { ticketId: Number(ticketIdInput) };
						if (enableChatbot) {
							const chatbotId = toTrimmedString(this.getNodeParameter('chatbotId', i, ''));
							if (!chatbotId) {
								throw new NodeOperationError(
									this.getNode(),
									'Informe o ID do ChatBot para ativar o chatbot neste ticket.',
									{ itemIndex: i },
								);
							}
							body.chatbotId = Number(chatbotId);
						} else {
							body.chatbotId = null;
						}
						responseData = await whazingApiRequest.call(this, 'POST', '/updatechatbot', body);

					} else if (operation === 'updateChatbot') {
						const ticketIdInput = this.getNodeParameter('ticketId', i, '') as string;
						responseData = await whazingApiRequest.call(this, 'POST', '/updatechatbot', {
							ticketId:  Number(ticketIdInput),
							chatbotId: Number(this.getNodeParameter('chatbotId', i, '')),
						});

					} else if (operation === 'listMessages' || operation === 'get') {
						const ticketIdInput = String(this.getNodeParameter('ticketId', i, '') ?? '').trim();
						if (!ticketIdInput) {
							throw new NodeOperationError(this.getNode(), 'Informe o ID do Ticket.', { itemIndex: i });
						}
						const pagination = this.getNodeParameter('ticketMessagePagination', i, {}) as IDataObject;
						const qs: IDataObject = {};
						if (pagination.page !== undefined && pagination.page !== '') {
							qs.page = Number(pagination.page);
						}
						if (pagination.rowsPerPage !== undefined && pagination.rowsPerPage !== '') {
							qs.rowsPerPage = Number(pagination.rowsPerPage);
						}
						responseData = await whazingApiRequest.call(
							this,
							'GET',
							`/ticket/${encodeURIComponent(ticketIdInput)}`,
							{},
							qs,
						);

					} else {
						throw new NodeOperationError(
							this.getNode(),
							`Operação "${operation}" não reconhecida para o recurso "${resource}".`,
							{ itemIndex: i },
						);
					}

				// ===========================================================
				// RECURSO: Canal
				// ===========================================================
				} else if (resource === 'channel') {

					if (operation === 'getStatus') {
						responseData = await whazingApiRequest.call(this, 'GET', '/statuschannel');
					} else if (operation === 'listGroups') {
						responseData = await whazingApiRequest.call(this, 'GET', '/grupos');
					} else if (operation === 'getQrCode') {
						responseData = await whazingApiRequest.call(this, 'POST', '/qrcode', { number: null });
					} else if (operation === 'logout') {
						responseData = await whazingApiRequest.call(this, 'POST', '/logout', {});
					} else if (operation === 'restart') {
						responseData = await whazingApiRequest.call(this, 'POST', '/restart', {});

					} else {
						throw new NodeOperationError(
							this.getNode(),
							`Operação "${operation}" não reconhecida para o recurso "${resource}".`,
							{ itemIndex: i },
						);
					}

				// ===========================================================
				// RECURSO: Kanban Pro
				// ===========================================================
				} else if (resource === 'kanban') {

					if (operation === 'getBoards') {
						responseData = await kanbanApiRequest(this, 'GET', '/kanban/boards');

					} else if (operation === 'getColumns') {
						const boardId = toTrimmedString(this.getNodeParameter('boardId', i, ''));
						responseData = await kanbanApiRequest(this, 'GET', `/kanban/boards/${boardId}/columns`);

					} else if (operation === 'getCards') {
						const boardId = toTrimmedString(this.getNodeParameter('boardId', i, ''));
						const qs: IDataObject = {};
						const columnId = toTrimmedString(this.getNodeParameter('columnId', i, ''));
						const priority = toTrimmedString(this.getNodeParameter('kanbanPriority', i, ''));
						const contactId = toTrimmedString(this.getNodeParameter('contactId', i, ''));
						const filters = this.getNodeParameter('kanbanFilters', i, {}) as IDataObject;

						if (columnId) qs.columnId = columnId;
						if (priority && priority !== 'none') qs.priority = priority;
						if (contactId) qs.contactId = contactId;
						if (filters.search) qs.search = filters.search;
						if (filters.includeArchived) qs.includeArchived = 'true';

						responseData = await kanbanApiRequest(this, 'GET', `/kanban/boards/${boardId}/cards`, {}, qs);

					} else if (operation === 'getCard') {
						const cardId = toTrimmedString(this.getNodeParameter('cardId', i, ''));
						responseData = await kanbanApiRequest(this, 'GET', `/kanban/cards/${cardId}`);

					} else if (operation === 'getContactCards') {
						const contactIdInput = toTrimmedString(this.getNodeParameter('contactId', i, ''));
						const qs: IDataObject = {};
						const filters = this.getNodeParameter('kanbanFilters', i, {}) as IDataObject;
						if (filters.includeArchived) qs.includeArchived = 'true';

						responseData = await kanbanApiRequest(this, 'GET', `/kanban/contact/${contactIdInput}/cards`, {}, qs);

					} else if (operation === 'createOrMoveCard') {
						const boardIdVal = this.getNodeParameter('boardId', i, '');
						const columnIdVal = this.getNodeParameter('columnId', i, '');
						const contactIdVal = this.getNodeParameter('contactId', i, '');
						const ticketIdInput = toTrimmedString(this.getNodeParameter('ticketId', i, ''));

						if (!contactIdVal && !ticketIdInput) {
							throw new NodeOperationError(
								this.getNode(),
								'Informe o ID do Contato ou o ID do Ticket para criar/mover o card.',
								{ itemIndex: i },
							);
						}

						const body: IDataObject = {
							boardId:   isNaN(Number(boardIdVal)) ? boardIdVal : Number(boardIdVal),
							columnId:  isNaN(Number(columnIdVal)) ? columnIdVal : Number(columnIdVal),
							action:    this.getNodeParameter('kanbanAction', i, 'create_or_move'),
						};

						if (contactIdVal) {
							body.contactId = isNaN(Number(contactIdVal)) ? contactIdVal : Number(contactIdVal);
						}

						const title    = this.getNodeParameter('cardTitle',      i, '') as string;
						const priority = this.getNodeParameter('kanbanPriority', i, 'none') as string;
						const note     = this.getNodeParameter('kanbanNote',     i, '') as string;
						const tagsInput = this.getNodeParameter('tags', i, '') as string | string[] | number[];

						if (title)    body.title    = title;
						if (priority && priority !== 'none') body.priority = priority;
						if (note)     body.note     = note;
						if (ticketIdInput) body.ticketId = isNaN(Number(ticketIdInput)) ? ticketIdInput : Number(ticketIdInput);
						applyKanbanLabelIds(body, tagsInput);

						responseData = await kanbanApiRequest(this, 'POST', '/kanban/card', body);

					} else if (operation === 'updateCard') {
						const cardId = toTrimmedString(this.getNodeParameter('cardId', i, ''));
						const body: IDataObject = {};

						const title    = this.getNodeParameter('cardTitle',      i, '') as string;
						const priority = this.getNodeParameter('kanbanPriority', i, 'none') as string;
						const columnId = toTrimmedString(this.getNodeParameter('columnId',       i, ''));
						const note     = this.getNodeParameter('kanbanNote',     i, '') as string;
						const assignee = toTrimmedString(this.getNodeParameter('assigneeId',     i, ''));
						const dueDate  = toTrimmedString(this.getNodeParameter('kanbanDueDate',  i, ''));
						const tagsInput = this.getNodeParameter('tags', i, '') as string | string[] | number[];
						const advanced  = this.getNodeParameter('kanbanAdvancedUpdate', i, {}) as IDataObject;

						if (title)    body.title    = title;
						if (priority && priority !== 'none') body.priority = priority;
						if (columnId) body.columnId = isNaN(Number(columnId)) ? columnId : Number(columnId);
						if (note)     body.note     = note;
						if (assignee) body.assigneeId = isNaN(Number(assignee)) ? assignee : Number(assignee);
						if (dueDate)  body.dueDate  = formatDateParam(dueDate);
						applyKanbanLabelIds(body, tagsInput);
						applyKanbanAdvancedFields(body, advanced);

						if (Object.keys(body).length === 0) {
							throw new NodeOperationError(
								this.getNode(),
								'Informe ao menos um campo para atualizar o card.',
								{ itemIndex: i },
							);
						}

						responseData = await kanbanApiRequest(this, 'PUT', `/kanban/card/${cardId}`, body);

					} else if (operation === 'getChecklists') {
						const cardId = toTrimmedString(this.getNodeParameter('cardId', i, ''));
						responseData = await kanbanApiRequest(this, 'GET', `/kanban/cards/${cardId}/checklists`);

					} else if (operation === 'createChecklistItem') {
						const cardId = toTrimmedString(this.getNodeParameter('cardId', i, ''));
						const text   = toTrimmedString(this.getNodeParameter('checklistText', i, ''));
						if (!text) {
							throw new NodeOperationError(this.getNode(), 'O texto do item de checklist é obrigatório.', { itemIndex: i });
						}
						const body: IDataObject = { text };
						const assigneeId = toTrimmedString(this.getNodeParameter('checklistAssigneeId', i, ''));
						const dueDate    = toTrimmedString(this.getNodeParameter('checklistDueDate',    i, ''));
						const parsedAssignee = parseOptionalId(assigneeId);
						if (parsedAssignee !== undefined) body.assigneeId = parsedAssignee;
						if (dueDate) body.dueDate = formatDateParam(dueDate);
						responseData = await kanbanApiRequest(this, 'POST', `/kanban/cards/${cardId}/checklists`, body);

					} else if (operation === 'updateChecklistItem') {
						const itemId = toTrimmedString(this.getNodeParameter('checklistItemId', i, ''));
						const body: IDataObject = {};
						const text = toTrimmedString(this.getNodeParameter('checklistText', i, ''));
						if (text) body.text = text;

						const doneAction = this.getNodeParameter('checklistDoneAction', i, 'noChange') as string;
						if (doneAction === 'done') body.done = true;
						else if (doneAction === 'pending') body.done = false;

						const rawAssigneeId = this.getNodeParameter('checklistAssigneeId', i, '');
						const assigneeId = toTrimmedString(rawAssigneeId);
						const dueDate    = toTrimmedString(this.getNodeParameter('checklistDueDate',    i, ''));
						if (rawAssigneeId !== '') {
							body.assigneeId = assigneeId ? parseOptionalId(assigneeId) : null;
						}
						if (dueDate) body.dueDate = formatDateParam(dueDate);

						if (Object.keys(body).length === 0) {
							throw new NodeOperationError(
								this.getNode(),
								'Informe ao menos um campo para atualizar o item de checklist.',
								{ itemIndex: i },
							);
						}

						responseData = await kanbanApiRequest(this, 'PUT', `/kanban/checklists/${itemId}`, body);

					} else if (operation === 'deleteChecklistItem') {
						const itemId = toTrimmedString(this.getNodeParameter('checklistItemId', i, ''));
						responseData = await kanbanApiRequest(this, 'DELETE', `/kanban/checklists/${itemId}`);

					} else if (operation === 'reorderChecklist') {
						const cardId = toTrimmedString(this.getNodeParameter('cardId', i, ''));
						const itemIdsInput = this.getNodeParameter('checklistItemIds', i, '') as string;
						const itemIds = parseIdList(itemIdsInput);
						if (!itemIds || itemIds.length === 0) {
							throw new NodeOperationError(
								this.getNode(),
								'Informe os IDs dos itens na ordem desejada (ex: 14,12,10).',
								{ itemIndex: i },
							);
						}
						responseData = await kanbanApiRequest(
							this,
							'POST',
							`/kanban/cards/${cardId}/checklists/reorder`,
							{ itemIds },
						);

					} else if (operation === 'deleteCard') {
						const cardId    = toTrimmedString(this.getNodeParameter('cardId', i, ''));
						const permanent = this.getNodeParameter('permanentDelete', i, false) as boolean;
						const qs: IDataObject = {};
						if (permanent) qs.permanent = 'true';

						responseData = await kanbanApiRequest(this, 'DELETE', `/kanban/card/${cardId}`, {}, qs);

					} else {
						throw new NodeOperationError(
							this.getNode(),
							`Operação "${operation}" não reconhecida para o recurso "${resource}".`,
							{ itemIndex: i },
						);
					}

				// ===========================================================
				// RECURSO: Admin
				// ===========================================================
				} else if (resource === 'admin') {

					if (operation === 'listTenants') {
						responseData = await adminApiRequest.call(this, 'GET', '');

					} else if (operation === 'listPlans') {
						responseData = await adminApiRequest.call(this, 'GET', '/plans');

					} else if (operation === 'getTenant') {
						const tenantId = toTrimmedString(this.getNodeParameter('tenantId', i, ''));
						responseData = await adminApiRequest.call(this, 'GET', '', { tenantId });

					} else if (operation === 'createTenant') {
						const createBody: IDataObject = {
							name:       this.getNodeParameter('adminUserName', i, '') as string,
							email:      this.getNodeParameter('adminEmail',    i, '') as string,
							password:   this.getNodeParameter('adminPassword', i, '') as string,
							tenantName: this.getNodeParameter('tenantName',   i, '') as string,
							phone:      this.getNodeParameter('adminPhone',   i, '') as string,
							plano:      toTrimmedString(this.getNodeParameter('planId',       i, '1')),
							timetest:   toTrimmedString(this.getNodeParameter('timeTest',     i, '3')),
							recurrence: this.getNodeParameter('recurrence',   i, 'MENSAL') as string,
							status:     this.getNodeParameter('tenantStatus', i, 'active') as string,
							trial:      this.getNodeParameter('tenantTrial',  i, false) as boolean,
							affiliate:  this.getNodeParameter('tenantAffiliate', i, false) as boolean,
						};
						const referralId = toTrimmedString(this.getNodeParameter('referralId', i, ''));
						if (referralId) createBody.referralId = referralId;
						const notes = toTrimmedString(this.getNodeParameter('tenantNotes', i, ''));
						if (notes) createBody.notes = notes;
						responseData = await adminApiRequest.call(this, 'POST', '/createtenant', createBody);

					} else if (operation === 'updateTenant') {
						const tenantId = toTrimmedString(this.getNodeParameter('tenantId', i, ''));
						if (tenantId === '1') throw new NodeOperationError(this.getNode(), 'O tenant ID 1 é o administrador global e não pode ser editado.', { itemIndex: i });
						const body: IDataObject = { tenantId };

						const tenantName = toTrimmedString(this.getNodeParameter('tenantName', i, ''));
						const adminEmail = toTrimmedString(this.getNodeParameter('adminEmail', i, ''));
						const adminPhone = toTrimmedString(this.getNodeParameter('adminPhone', i, ''));
						const planId     = toTrimmedString(this.getNodeParameter('planId',     i, ''));
						const recurrence = toTrimmedString(this.getNodeParameter('recurrence', i, ''));
						const status     = toTrimmedString(this.getNodeParameter('tenantStatus', i, ''));
						const trialRaw   = this.getNodeParameter('tenantTrial', i, '') as string | boolean;
						const dueDateVal = toTrimmedString(this.getNodeParameter('dueDate',    i, ''));
						const clearNotes = this.getNodeParameter('clearTenantNotes', i, false) as boolean;
						const notes      = toTrimmedString(this.getNodeParameter('tenantNotes', i, ''));
						const menuPerms  = this.getNodeParameter('menuPermissions', i, {}) as IDataObject;

						if (tenantName) body.tenantName = tenantName;
						if (adminEmail) body.email      = adminEmail;
						if (adminPhone) body.phone      = adminPhone;
						if (planId)     body.plano      = planId;
						if (recurrence) body.recurrence = recurrence;
						if (status)     body.status     = status;
						if (typeof trialRaw === 'boolean') {
							body.trial = trialRaw;
						} else if (trialRaw === 'true' || trialRaw === 'false') {
							body.trial = trialRaw === 'true';
						}
						if (dueDateVal) body.dueDate = dueDateVal.includes('T') ? dueDateVal : formatDateParam(dueDateVal);

						if (clearNotes) {
							body.notes = null;
						} else if (notes) {
							body.notes = notes;
						}

						const menuKeys = [
							'crm', 'kanbanpro', 'chatinterno', 'mensagensrapidas',
							'tarefas', 'despedida', 'agendamentos', 'ajuda',
							'financeiro', 'motivoencerramento', 'campanha', 'followup',
						];
						for (const key of menuKeys) {
							if (menuPerms[key] !== undefined) {
								body[key] = Boolean(menuPerms[key]);
							}
						}

						if (Object.keys(body).length <= 1) {
							throw new NodeOperationError(
								this.getNode(),
								'Informe ao menos um campo (dados da empresa, anotação ou menu) para atualizar a empresa.',
								{ itemIndex: i },
							);
						}

						responseData = await adminApiRequest.call(this, 'POST', '/updatetenant', body);

					} else if (operation === 'addMonth') {
						const tenantId = toTrimmedString(this.getNodeParameter('tenantId', i, ''));
						if (tenantId === '1') throw new NodeOperationError(this.getNode(), 'O tenant ID 1 é o administrador global e não pode ser editado.', { itemIndex: i });
						responseData = await adminApiRequest.call(this, 'POST', '/addMonth', { tenantId });

					} else if (operation === 'listUsers') {
						const tenantId = toTrimmedString(this.getNodeParameter('tenantId', i, ''));
						responseData = await adminApiRequest.call(this, 'GET', `/users/${tenantId}`);

					} else if (operation === 'changePassword') {
						const userId = toTrimmedString(this.getNodeParameter('userId', i, ''));
						if (userId === '1') throw new NodeOperationError(this.getNode(), 'O usuário ID 1 é o administrador global e não pode ter a senha alterada.', { itemIndex: i });
						responseData = await adminApiRequest.call(this, 'POST', '/users', {
							userId,
							password: this.getNodeParameter('adminPassword', i, '') as string,
						});
					} else {
						throw new NodeOperationError(this.getNode(), `Operação "${operation}" não reconhecida para o recurso "${resource}".`, { itemIndex: i });
					}
				} else if (resource === 'invoice') {

					if (operation === 'getInvoices') {
						const tenantId = toTrimmedString(this.getNodeParameter('tenantId', i, ''));
						const status = this.getNodeParameter('invoiceStatusFilter', i, 'all') as string;
						const qs: IDataObject = {};
						if (status && status !== 'all') {
							qs.status = status;
						}
						responseData = await adminApiRequest.call(this, 'GET', `/invoices/${tenantId}`, {}, qs);

					} else if (operation === 'getInvoicesOpen') {
						const tenantId = toTrimmedString(this.getNodeParameter('tenantId', i, ''));
						responseData = await adminApiRequest.call(this, 'GET', `/invoices/${tenantId}/open`);

					} else if (operation === 'generatePaymentPix') {
						const invoiceId = toTrimmedString(this.getNodeParameter('invoiceId', i, ''));
						const price = this.getNodeParameter('invoicePrice', i, 0) as number;
						const body: IDataObject = {};
						if (price > 0) {
							body.price = price;
						}
						responseData = await adminApiRequest.call(this, 'POST', `/invoices/${invoiceId}/payment`, body);

					} else if (operation === 'markPaidManual') {
						const invoiceId = toTrimmedString(this.getNodeParameter('invoiceId', i, ''));
						responseData = await adminApiRequest.call(this, 'POST', `/invoices/${invoiceId}/paid`);

					} else if (operation === 'createInvoiceAvulsa') {
						const body: IDataObject = {
							tenantId: toTrimmedString(this.getNodeParameter('tenantId', i, '')),
							value: this.getNodeParameter('invoiceValue', i, 0) as number,
							dueDate: formatDateParam(this.getNodeParameter('invoiceDueDate', i, '')),
						};
						const detail = this.getNodeParameter('invoiceDetail', i, '') as string;
						if (detail) body.detail = detail;
						const recurrence = this.getNodeParameter('invoiceRecurrence', i, '') as string;
						if (recurrence) body.recurrence = recurrence;
						responseData = await adminApiRequest.call(this, 'POST', '/invoices/create', body);

					} else if (operation === 'updateInvoice') {
						const invoiceId = toTrimmedString(this.getNodeParameter('invoiceId', i, ''));
						const body: IDataObject = {};
						const detail = this.getNodeParameter('invoiceDetail', i, '') as string;
						if (detail) body.detail = detail;
						const value = this.getNodeParameter('invoiceValueOptional', i, 0) as number;
						if (value > 0) body.value = value;
						const dueDate = toTrimmedString(this.getNodeParameter('invoiceDueDateOptional', i, ''));
						if (dueDate) body.dueDate = formatDateParam(dueDate);
						const status = this.getNodeParameter('invoiceStatus', i, '') as string;
						if (status) body.status = status;
						responseData = await adminApiRequest.call(this, 'PUT', `/invoices/${invoiceId}`, body);

					} else if (operation === 'deleteInvoice') {
						const invoiceId = toTrimmedString(this.getNodeParameter('invoiceId', i, ''));
						responseData = await adminApiRequest.call(this, 'DELETE', `/invoices/${invoiceId}`);

					} else if (operation === 'recreateInvoices') {
						const tenantId = toTrimmedString(this.getNodeParameter('tenantId', i, ''));
						responseData = await adminApiRequest.call(this, 'POST', `/invoices/${tenantId}/recreate`);

					} else {
						throw new NodeOperationError(this.getNode(), `Operação "${operation}" não reconhecida para o recurso "${resource}".`, { itemIndex: i });
					}
				} else if (resource === 'nfse') {

					// ===========================================================
					// RECURSO: NFS-e (Nota Fiscal de Serviço Eletrônica)
					// Todos os endpoints NFS-e são sob a API Admin.
					// ===========================================================

					if (operation === 'getFiscalData') {
						const tenantId = toTrimmedString(this.getNodeParameter('tenantId', i, ''));
						responseData = await adminApiRequest.call(this, 'GET', `/nfse/fiscal/${tenantId}`);

					} else if (operation === 'updateFiscalData') {
						const tenantId   = toTrimmedString(this.getNodeParameter('tenantId',   i, ''));
						const fiscalData = this.getNodeParameter('fiscalData', i, {}) as IDataObject;
						const body: IDataObject = {};
						if (fiscalData.tenantFiscalName)              body.tenantFiscalName       = fiscalData.tenantFiscalName;
						if (fiscalData.cpfCnpj)                       body.cpfCnpj                = fiscalData.cpfCnpj;
						if (fiscalData.fiscalEmail)                   body.fiscalEmail             = fiscalData.fiscalEmail;
						if (fiscalData.fiscalMobilePhone)             body.fiscalMobilePhone       = fiscalData.fiscalMobilePhone;
						if (fiscalData.address)                       body.address                 = fiscalData.address;
						if (fiscalData.addressNumber)                 body.addressNumber            = fiscalData.addressNumber;
						if (fiscalData.complement)                    body.complement              = fiscalData.complement;
						if (fiscalData.province)                      body.province                = fiscalData.province;
						if (fiscalData.city)                          body.city                    = fiscalData.city;
						if (fiscalData.state)                         body.state                   = fiscalData.state;
						if (fiscalData.postalCode)                    body.postalCode              = fiscalData.postalCode;
						if (fiscalData.invoiceEmissionEnabled !== undefined) body.invoiceEmissionEnabled = fiscalData.invoiceEmissionEnabled;
						responseData = await adminApiRequest.call(this, 'PUT', `/nfse/fiscal/${tenantId}`, body);

					} else if (operation === 'listNfse') {
						const filters = this.getNodeParameter('nfseFilters', i, {}) as IDataObject;
						const qs: IDataObject = {};
						if (filters.tenantId)   qs.tenantId   = filters.tenantId;
						if (filters.status)     qs.status     = filters.status;
						if (filters.invoiceId)  qs.invoiceId  = filters.invoiceId;
						if (filters.startDate)  qs.startDate  = formatDateParam(filters.startDate);
						if (filters.endDate)    qs.endDate    = formatDateParam(filters.endDate);
						if (filters.pageNumber) qs.pageNumber = filters.pageNumber;
						if (filters.pageSize)   qs.pageSize   = filters.pageSize;
						responseData = await adminApiRequest.call(this, 'GET', '/nfse', {}, qs);

					} else if (operation === 'getNfse') {
						const nfseId = toTrimmedString(this.getNodeParameter('nfseId', i, ''));
						responseData = await adminApiRequest.call(this, 'GET', `/nfse/${nfseId}`);

					} else if (operation === 'getNfseByInvoice') {
						const invoiceId = toTrimmedString(this.getNodeParameter('invoiceId', i, ''));
						responseData = await adminApiRequest.call(this, 'GET', `/nfse/invoices/${invoiceId}`);

					} else if (operation === 'scheduleNfse') {
						const invoiceId     = toTrimmedString(this.getNodeParameter('invoiceId',        i, ''));
						const effectiveDate = toTrimmedString(this.getNodeParameter('nfseEffectiveDate', i, ''));
						const body: IDataObject = {};
						if (effectiveDate) body.effectiveDate = formatDateParam(effectiveDate);
						responseData = await adminApiRequest.call(this, 'POST', `/nfse/invoices/${invoiceId}/schedule`, body);

					} else if (operation === 'authorizeNfse') {
						const nfseId = toTrimmedString(this.getNodeParameter('nfseId', i, ''));
						responseData = await adminApiRequest.call(this, 'POST', `/nfse/${nfseId}/authorize`);

					} else if (operation === 'cancelNfse') {
						const nfseId = toTrimmedString(this.getNodeParameter('nfseId', i, ''));
						responseData = await adminApiRequest.call(this, 'POST', `/nfse/${nfseId}/cancel`);

					} else if (operation === 'syncNfse') {
						const nfseId = toTrimmedString(this.getNodeParameter('nfseId', i, ''));
						responseData = await adminApiRequest.call(this, 'POST', `/nfse/${nfseId}/sync`);

					} else if (operation === 'downloadNfsePdf') {
						const nfseId = toTrimmedString(this.getNodeParameter('nfseId', i, ''));
						responseData = await adminApiRequest.call(this, 'GET', `/nfse/${nfseId}/download/pdf`);

					} else if (operation === 'downloadNfseXml') {
						const nfseId = toTrimmedString(this.getNodeParameter('nfseId', i, ''));
						responseData = await adminApiRequest.call(this, 'GET', `/nfse/${nfseId}/download/xml`);

					} else {
						throw new NodeOperationError(this.getNode(), `Operação "${operation}" não reconhecida para o recurso "${resource}".`, { itemIndex: i });
					}

				// ===========================================================
				// RECURSO: Agendamento De Mensagem (schedule)
				// ===========================================================
				} else if (resource === 'schedule') {

					if (operation === 'createSchedule') {
						if (!number) {
							throw new NodeOperationError(this.getNode(), 'Informe o Número do WhatsApp (ou ID de grupo) para criar o agendamento.', { itemIndex: i });
						}
						const scheduledAt = this.getNodeParameter('scheduledAt', i, '') as string;
						if (!scheduledAt) {
							throw new NodeOperationError(this.getNode(), 'Informe a Data/Hora do envio para criar o agendamento.', { itemIndex: i });
						}
						const messageType = this.getNodeParameter('scheduleMessageType', i, 'text') as string;

						if (messageType === 'text') {
							const body: IDataObject = { number, body: this.getNodeParameter('scheduleBody', i, '') as string, scheduledAt };
							responseData = await whazingApiRequest.call(this, 'POST', '/schedule', body);

						} else if (messageType === 'media') {
							const sendMethod = this.getNodeParameter('scheduleSendMethod', i, 'url') as string;
							const commonFields: IDataObject = {
								number, body: this.getNodeParameter('scheduleBody', i, '') as string, scheduledAt,
							};
							let mediaPart: IMediaPart;
							if (sendMethod === 'url') {
								const mediaUrl = toTrimmedString(this.getNodeParameter('scheduleMediaUrl', i, ''));
								if (!mediaUrl) throw new NodeOperationError(this.getNode(), 'A URL da mídia é obrigatória.', { itemIndex: i });
								const downloaded = await downloadFileFromUrl(this, mediaUrl, 'arquivo');
								mediaPart = {
									value: downloaded.buffer,
									options: { filename: downloaded.fileName, contentType: downloaded.contentType },
								};
							} else if (sendMethod === 'base64') {
								const b64 = toTrimmedString(this.getNodeParameter('scheduleMediaBase64', i, ''));
								const fName = toTrimmedString(this.getNodeParameter('scheduleMediaFileName', i, 'arquivo.png')) || 'arquivo.png';
								const decoded = decodeBase64Input(b64, 'application/octet-stream', fName);
								mediaPart = {
									value: decoded.buffer,
									options: { filename: decoded.fileName, contentType: decoded.contentType },
								};
							} else {
								const binaryPropertyName = this.getNodeParameter('scheduleBinaryPropertyName', i, 'data') as string;
								const binaryData = this.helpers.assertBinaryData(i, binaryPropertyName);
								mediaPart = {
									value: await this.helpers.getBinaryDataBuffer(i, binaryPropertyName),
									options: {
										filename: binaryData.fileName || 'arquivo',
										contentType: binaryData.mimeType || 'application/octet-stream',
									},
								};
							}
							const formData: IDataObject = {
								...commonFields,
								media: mediaPart,
							};
							responseData = await whazingApiRequest.call(this, 'POST', '/schedule', {}, {}, undefined, {}, undefined, formData);

						} else if (messageType === 'template') {
							const templateName = toTrimmedString(this.getNodeParameter('scheduleTemplateName', i, ''));
							if (!templateName) throw new NodeOperationError(this.getNode(), 'Informe o Nome do Template para o agendamento.', { itemIndex: i });
							const body: IDataObject = {
								number,
								messageType: 'template',
								templateName,
								templateLanguage: this.getNodeParameter('scheduleTemplateLanguage', i, 'pt_BR') as string,
								templateComponents: getScheduleTemplateComponents(),
								scheduledAt,
							};
							responseData = await whazingApiRequest.call(this, 'POST', '/schedule', body);

						} else if (messageType === 'buttons') {
							const buttonsText = toTrimmedString(this.getNodeParameter('scheduleButtonsText', i, ''));
							if (!buttonsText) throw new NodeOperationError(this.getNode(), 'Informe a Mensagem dos Botões para o agendamento.', { itemIndex: i });
							const body: IDataObject = {
								number,
								messageType: 'buttons',
								buttons: { text: buttonsText, choices: getScheduleChoices() },
								scheduledAt,
							};
							responseData = await whazingApiRequest.call(this, 'POST', '/schedule', body);
						}

					} else if (operation === 'getSchedule') {
						const scheduleId = toTrimmedString(this.getNodeParameter('scheduleId', i, ''));
						responseData = await whazingApiRequest.call(this, 'GET', `/schedule/${scheduleId}`);

					} else if (operation === 'listSchedules') {
						const filters = this.getNodeParameter('scheduleFilters', i, {}) as IDataObject;
						const qs: IDataObject = {};
						if (filters.status) qs.status = filters.status;
						if (number) qs.number = number;
						responseData = await whazingApiRequest.call(this, 'GET', '/schedules', {}, qs);

					} else if (operation === 'deleteSchedule') {
						const scheduleId = toTrimmedString(this.getNodeParameter('scheduleId', i, ''));
						responseData = await whazingApiRequest.call(this, 'DELETE', `/schedule/${scheduleId}`);

					} else {
						throw new NodeOperationError(this.getNode(), `Operação "${operation}" não reconhecida para o recurso "${resource}".`, { itemIndex: i });
					}

				// ===========================================================
				// RECURSO: Agenda (calendários, profissionais, compromissos)
				// ===========================================================
				} else if (resource === 'agenda') {

					if (operation === 'listCalendars') {
						responseData = await whazingApiRequest.call(this, 'GET', '/agenda/calendars');

					} else if (operation === 'listProfessionals') {
						const calendarId = toTrimmedString(this.getNodeParameter('calendarId', i, ''));
						const qs: IDataObject = {};
						if (calendarId) qs.calendarId = calendarId;
						responseData = await whazingApiRequest.call(this, 'GET', '/agenda/professionals', {}, qs);

					} else if (operation === 'listServices') {
						const professionalId = toTrimmedString(this.getNodeParameter('professionalId', i, ''));
						const qs: IDataObject = {};
						if (professionalId) qs.professionalId = professionalId;
						responseData = await whazingApiRequest.call(this, 'GET', '/agenda/services', {}, qs);

					} else if (operation === 'createAppointment') {
						const mode = this.getNodeParameter('appointmentMode', i, 'service') as string;
						const startAt = toTrimmedString(this.getNodeParameter('startAt', i, ''));
						if (!startAt) throw new NodeOperationError(this.getNode(), 'Informe o horário de Início do compromisso.', { itemIndex: i });

						const calendarIdRaw = this.getNodeParameter('calendarId', i, '');
						const professionalIdRaw = this.getNodeParameter('professionalId', i, '');
						const body: IDataObject = {
							calendarId: parseOptionalId(calendarIdRaw) ?? toTrimmedString(calendarIdRaw),
							professionalId: parseOptionalId(professionalIdRaw) ?? toTrimmedString(professionalIdRaw),
							startAt,
						};
						const notes = this.getNodeParameter('appointmentNotes', i, '') as string;
						if (notes) body.notes = notes;

						if (mode === 'service') {
							const serviceIdRaw = this.getNodeParameter('calendarServiceId', i, '');
							body.calendarServiceId = parseOptionalId(serviceIdRaw) ?? toTrimmedString(serviceIdRaw);
							if (number) body.number = number;
						} else {
							body.title = this.getNodeParameter('appointmentTitle', i, '') as string;
							const endAt = toTrimmedString(this.getNodeParameter('endAt', i, ''));
							if (!endAt) throw new NodeOperationError(this.getNode(), 'Informe o horário de Fim do compromisso no modo manual.', { itemIndex: i });
							body.endAt = endAt;
						}
						responseData = await whazingApiRequest.call(this, 'POST', '/agenda', body);

					} else if (operation === 'getAppointment') {
						const agendaId = toTrimmedString(this.getNodeParameter('agendaId', i, ''));
						responseData = await whazingApiRequest.call(this, 'GET', `/agenda/${agendaId}`);

					} else if (operation === 'listAppointments') {
						const filters = this.getNodeParameter('agendaFilters', i, {}) as IDataObject;
						const qs: IDataObject = {};
						if (filters.startDate) qs.startDate = filters.startDate;
						if (filters.endDate)   qs.endDate   = filters.endDate;
						if (number) qs.number = number;
						responseData = await whazingApiRequest.call(this, 'GET', '/agenda', {}, qs);

					} else if (operation === 'updateAppointment') {
						const agendaId = toTrimmedString(this.getNodeParameter('agendaId', i, ''));
						const body: IDataObject = {};
						const startAt = toTrimmedString(this.getNodeParameter('startAt', i, ''));
						const endAt   = toTrimmedString(this.getNodeParameter('endAt',   i, ''));
						const notes   = this.getNodeParameter('appointmentNotes', i, '') as string;
						if (startAt) body.startAt = startAt;
						if (endAt)   body.endAt   = endAt;
						if (notes)   body.notes   = notes;
						responseData = await whazingApiRequest.call(this, 'PUT', `/agenda/${agendaId}`, body);

					} else if (operation === 'deleteAppointment') {
						const agendaId = toTrimmedString(this.getNodeParameter('agendaId', i, ''));
						responseData = await whazingApiRequest.call(this, 'DELETE', `/agenda/${agendaId}`);

					} else {
						throw new NodeOperationError(this.getNode(), `Operação "${operation}" não reconhecida para o recurso "${resource}".`, { itemIndex: i });
					}

				// ===========================================================
				// RECURSO: SMS
				// ===========================================================
				} else if (resource === 'sms') {

					if (operation === 'sendSms') {
						if (!number) {
							throw new NodeOperationError(this.getNode(), 'Informe o Número do WhatsApp para enviar o SMS.', { itemIndex: i });
						}
						const body: IDataObject = { number, body: this.getNodeParameter('smsBody', i, '') as string };
						responseData = await whazingApiRequest.call(this, 'POST', '/sendsms', body);

					} else {
						throw new NodeOperationError(this.getNode(), `Operação "${operation}" não reconhecida para o recurso "${resource}".`, { itemIndex: i });
					}

				// ===========================================================
				// RECURSO: Anotações (Ticket Notes)
				// ===========================================================
				} else if (resource === 'ticketNote') {

					if (operation === 'createNote') {
						const targetType = this.getNodeParameter('noteTargetType', i, 'ticketId') as string;
						const noteText = toTrimmedString(this.getNodeParameter('note', i, ''));
						if (!noteText) {
							throw new NodeOperationError(this.getNode(), 'O texto da anotação é obrigatório.', { itemIndex: i });
						}

						const body: IDataObject = { note: noteText };

						if (targetType === 'ticketId') {
							const ticketIdInput = toTrimmedString(this.getNodeParameter('ticketId', i, ''));
							if (!ticketIdInput) {
								throw new NodeOperationError(this.getNode(), 'Informe o ID do Ticket para criar a anotação.', { itemIndex: i });
							}
							body.ticketId = Number(ticketIdInput);
						} else {
							const numInput = toTrimmedString(this.getNodeParameter('number', i, ''));
							if (!numInput) {
								throw new NodeOperationError(this.getNode(), 'Informe o Número do WhatsApp para criar a anotação.', { itemIndex: i });
							}
							body.number = formatPhoneNumber(numInput);
						}

						const additionalFields = this.getNodeParameter('noteAdditionalFields', i, {}) as IDataObject;
						if (additionalFields.userIdNotification) {
							const rawUsers = String(additionalFields.userIdNotification).trim();
							if (rawUsers) {
								body.userIdNotification = rawUsers.split(',').map((u) => u.trim()).filter(Boolean);
							}
						}
						if (additionalFields.equipeIdNotification) {
							const rawEquipes = String(additionalFields.equipeIdNotification).trim();
							if (rawEquipes) {
								body.equipeIdNotification = rawEquipes.split(',').map((e) => e.trim()).filter(Boolean);
							}
						}

						responseData = await whazingApiRequest.call(this, 'POST', '/ticketnote', body);

					} else if (operation === 'getNote') {
						const noteId = toTrimmedString(this.getNodeParameter('noteId', i, ''));
						if (!noteId) {
							throw new NodeOperationError(this.getNode(), 'Informe o ID da Anotação para consultar.', { itemIndex: i });
						}
						responseData = await whazingApiRequest.call(this, 'GET', `/ticketnote/${encodeURIComponent(noteId)}`);

					} else if (operation === 'deleteNote') {
						const noteId = toTrimmedString(this.getNodeParameter('noteId', i, ''));
						if (!noteId) {
							throw new NodeOperationError(this.getNode(), 'Informe o ID da Anotação para apagar.', { itemIndex: i });
						}
						responseData = await whazingApiRequest.call(this, 'DELETE', `/ticketnote/${encodeURIComponent(noteId)}`);

					} else if (operation === 'listByTicket') {
						const ticketIdInput = toTrimmedString(this.getNodeParameter('ticketId', i, ''));
						if (!ticketIdInput) {
							throw new NodeOperationError(this.getNode(), 'Informe o ID do Ticket para listar as anotações.', { itemIndex: i });
						}
						responseData = await whazingApiRequest.call(this, 'GET', `/ticketnote/ticket/${encodeURIComponent(ticketIdInput)}`);

					} else if (operation === 'listByContact') {
						const lookupBy = this.getNodeParameter('contactLookupBy', i, 'contactId') as string;
						if (lookupBy === 'number') {
							const numInput = toTrimmedString(this.getNodeParameter('number', i, ''));
							if (!numInput) {
								throw new NodeOperationError(this.getNode(), 'Informe o Número do WhatsApp do contato.', { itemIndex: i });
							}
							const formatted = formatPhoneNumber(numInput);
							responseData = await whazingApiRequest.call(this, 'GET', '/ticketnote/contact/', {}, { number: formatted });
						} else {
							const contactIdInput = toTrimmedString(this.getNodeParameter('contactId', i, ''));
							if (!contactIdInput) {
								throw new NodeOperationError(this.getNode(), 'Informe o ID do Contato para listar as anotações.', { itemIndex: i });
							}
							responseData = await whazingApiRequest.call(this, 'GET', `/ticketnote/contact/${encodeURIComponent(contactIdInput)}`);
						}

					} else {
						throw new NodeOperationError(
							this.getNode(),
							`Operação "${operation}" não reconhecida para o recurso "${resource}".`,
							{ itemIndex: i },
						);
					}

				} else if (resource === 'catalog') {
					responseData = await executeCatalogOperation(this, operation, i);

				} else if (resource === 'charge') {
					responseData = await executeChargeOperation(this, operation, i);

				} else if (resource === 'instagram') {
					responseData = await executeInstagramOperation(this, operation, i);

				} else if (resource === 'tag') {
					responseData = await executeTagOperation(this, operation, i);

				} else {
					throw new NodeOperationError(this.getNode(), `Recurso "${resource}" não reconhecido.`, { itemIndex: i });
				}

				const normalizedResponse =
					responseData === undefined || responseData === null || responseData === ''
						? { success: true }
						: responseData;
				const executionData = this.helpers
					.returnJsonArray(normalizedResponse as IDataObject[])
					.map((json) => ({ json: json as IDataObject, pairedItem: { item: i } }));
				returnData.push(...executionData);

			} catch (error) {
				let finalError = error as Error;

				// Credencial ausente ou excluída → instrução clara ao usuário
				if (finalError.message?.includes('does not exist for type') &&
						finalError.message?.includes('whazingApi')) {
					finalError = Object.assign(
						new Error(
							'Credencial Whazing não encontrada ou excluída. ' +
							'Abra as configurações deste node, acesse a seção de credenciais ' +
							'e selecione ou crie uma credencial válida do tipo "Whazing API".',
						),
						{ cause: error },
					);
				}

				if (this.continueOnFail()) {
					returnData.push({ json: { error: finalError.message }, pairedItem: i });
					continue;
				}
				throw new NodeOperationError(this.getNode(), finalError, { itemIndex: i });
			}
		}

		return [returnData];
	}
}