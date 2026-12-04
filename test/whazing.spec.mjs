import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
	formatPhoneNumber,
	translateApiError,
	whazingApiRequest,
} = require('../dist/nodes/Whazing/GenericFunctions.js');
const { whazingDescription } = require('../dist/nodes/Whazing/WhazingDescription.js');
const { executeTagOperation } = require('../dist/nodes/Whazing/TagHandlers.js');
const { executeInstagramOperation } = require('../dist/nodes/Whazing/InstagramHandlers.js');
const { Whazing } = require('../dist/nodes/Whazing/Whazing.node.js');

function createMockExecuteCtx(params = {}, opts = {}) {
	const calls = [];
	const adminCalls = [];
	const ctx = {
		getNode: () => ({ name: 'Whazing Test', type: 'whazing', typeVersion: 1 }),
		getInputData: () => [{ json: {} }],
		continueOnFail: () => Boolean(opts.continueOnFail),
		getCredentials: async () => ({
			baseUrl: 'https://api.exemplo.com/v1/api',
			apiToken: 'token-teste',
			adminUrl: 'https://api.exemplo.com/v1/api/admin',
			adminApiId: 'api-admin-teste',
			adminToken: 'admin-token-teste',
		}),
		getNodeParameter: (name, _itemIndex, fallback) =>
			Object.prototype.hasOwnProperty.call(params, name) ? params[name] : fallback,
		helpers: {
			returnJsonArray: (data) =>
				Array.isArray(data)
					? data.map((d) => ({ json: d }))
					: [{ json: data }],
			assertBinaryData: (_i, prop) => ({
				fileName: `${prop}.png`,
				mimeType: 'image/png',
			}),
			getBinaryDataBuffer: async () => Buffer.from('PNG_BIN'),
			httpRequestWithAuthentication: async (_credName, options) => {
				calls.push(options);
				if (Object.prototype.hasOwnProperty.call(opts, 'mockResponse')) {
					return opts.mockResponse;
				}
				return { ok: true, options };
			},
			httpRequest: async (options) => {
				adminCalls.push(options);
				if (options.encoding === 'arraybuffer') {
					return {
						body: Buffer.from('IMG_URL_BYTES'),
						headers: { 'content-type': 'image/jpeg' },
					};
				}
				if (Object.prototype.hasOwnProperty.call(opts, 'mockResponse')) {
					return opts.mockResponse;
				}
				return { ok: true, options };
			},
		},
	};
	return { ctx, calls, adminCalls };
}

test('formatPhoneNumber formata números brasileiros, internacionais, numéricos e preserva JIDs', () => {
	assert.equal(formatPhoneNumber('11 9 9999-9999'), '5511999999999');
	assert.equal(formatPhoneNumber('(11) 9999-9999'), '551199999999');
	assert.equal(formatPhoneNumber('5511999999999'), '5511999999999');
	assert.equal(formatPhoneNumber('+1 (347) 878-5374'), '13478785374');
	assert.equal(formatPhoneNumber(''), '');
	assert.equal(formatPhoneNumber(11999999999), '5511999999999');
	assert.equal(formatPhoneNumber(5511999999999), '5511999999999');
	assert.equal(formatPhoneNumber('12036304123456@g.us'), '12036304123456@g.us');
	assert.equal(formatPhoneNumber('12345@grupo'), '12345@grupo');
	assert.equal(formatPhoneNumber('999@lid'), '999@lid');
	assert.equal(formatPhoneNumber('5511999999999@s.whatsapp.net'), '5511999999999@s.whatsapp.net');
});

test('translateApiError traduz status HTTP e mensagens da API para PT-BR', () => {
	assert.match(translateApiError({ statusCode: 401 }), /Não autorizado \(401\)/);
	assert.match(translateApiError({ statusCode: 409 }), /Conflito \(409\)/);
	assert.match(
		translateApiError({ response: { data: { message: 'Catálogo não encontrado' } } }),
		/Catálogo não encontrado/,
	);
	assert.match(
		translateApiError({ response: { data: { message: 'Cobrança não encontrada' } } }),
		/Cobrança não encontrada/,
	);
	assert.match(
		translateApiError({ response: { data: { code: 'ERR_IG_COMMENT_NOT_FOUND', message: 'Not found' } } }),
		/Comentário do Instagram não encontrado/,
	);
	assert.match(
		translateApiError({ response: { data: { code: 'ERR_IG_PRIVATE_REPLY_ALREADY_SENT' } } }),
		/mensagem privada deste comentário já foi enviada/,
	);
	assert.match(
		translateApiError({ response: { data: { code: 'ERR_IG_PRIVATE_REPLY_WINDOW' } } }),
		/Prazo de 7 dias expirado/,
	);
	assert.match(
		translateApiError({ response: { data: { message: 'Etiqueta não encontrada' } } }),
		/Etiqueta não encontrada/,
	);
	assert.match(
		translateApiError({ statusCode: 404, response: { data: { error: 'ERR_NO_TAG_FOUND' } } }),
		/Etiqueta não encontrada ou não pertence à empresa do token/,
	);
	assert.match(
		translateApiError({ statusCode: 403, response: { data: { error: 'ERR_SESSION_NOT_AUTH_TOKEN' } } }),
		/Token inválido ou sessão não autenticada/,
	);
});

test('whazingDescription contém todos os recursos, novas operações e zero textos corrompidos', () => {
	const resourceProp = whazingDescription.find((p) => p.name === 'resource');
	assert.ok(resourceProp, 'Propriedade resource deve existir');
	const resourceValues = resourceProp.options.map((o) => o.value);
	assert.ok(resourceValues.includes('catalog'), 'Recurso catalog deve existir');
	assert.ok(resourceValues.includes('charge'), 'Recurso charge deve existir');
	assert.ok(resourceValues.includes('tag'), 'Recurso tag deve existir');
	assert.ok(resourceValues.includes('instagram'), 'Recurso instagram deve existir');
	assert.equal(resourceValues.length, 18);

	const jsonDump = JSON.stringify(whazingDescription);
	assert.ok(!jsonDump.includes('"Get Many"'), 'Não deve conter Get Many em inglês');
	assert.ok(!jsonDump.includes('Mensagens › Bailey"'), 'Deve usar Baileys');
	assert.ok(!/bot o|cabe alho|din mico|solicita o/.test(jsonDump), 'Não deve conter acentuação corrompida');
	assert.ok(jsonDump.includes('telegramThreadId'), 'Deve conter campo telegramThreadId');
	assert.ok(jsonDump.includes('listCrmLanes'), 'Deve conter operação listCrmLanes');
	assert.ok(jsonDump.includes('listGroups'), 'Deve conter operação listGroups');
	assert.ok(jsonDump.includes('tenantNotes'), 'Deve conter campo tenantNotes');
	assert.ok(jsonDump.includes('menuPermissions'), 'Deve conter campo menuPermissions');
	assert.ok(!jsonDump.includes('Whether the company'), 'Não deve conter descrições em inglês no recurso Admin');

	for (const expected of [
		'listTags',
		'createTag',
		'getTag',
		'updateTag',
		'deleteTag',
		'tagId',
		'replyComment',
		'privateReplyComment',
		'commentId',
		'ticketMessagePagination',
	]) {
		assert.ok(jsonDump.includes(expected), `Deve conter "${expected}" na descrição`);
	}
});

test('executeTagOperation executa CRUD de etiquetas corretamente', async () => {
	// listTags sem filtro
	{
		const { ctx, calls } = createMockExecuteCtx({ tagStatusFilter: '' });
		await executeTagOperation(ctx, 'listTags', 0);
		assert.equal(calls[0].method, 'GET');
		assert.equal(calls[0].url, 'https://api.exemplo.com/v1/api/tags');
		assert.equal(calls[0].qs, undefined);
	}
	// listTags apenas ativas / inativas
	{
		const { ctx, calls } = createMockExecuteCtx({ tagStatusFilter: 'true' });
		await executeTagOperation(ctx, 'listTags', 0);
		assert.deepEqual(calls[0].qs, { isActive: 'true' });
	}
	{
		const { ctx, calls } = createMockExecuteCtx({ tagStatusFilter: 'false' });
		await executeTagOperation(ctx, 'listTags', 0);
		assert.deepEqual(calls[0].qs, { isActive: 'false' });
	}
	// createTag envia campo "tag" (não "name"), color opcional
	{
		const { ctx, calls } = createMockExecuteCtx({
			tagName: 'Lead quente',
			tagColor: '#FF8800',
			tagIsActive: true,
		});
		await executeTagOperation(ctx, 'createTag', 0);
		assert.equal(calls[0].method, 'POST');
		assert.equal(calls[0].url, 'https://api.exemplo.com/v1/api/tags');
		assert.deepEqual(calls[0].body, { tag: 'Lead quente', color: '#FF8800', isActive: true });
	}
	{
		const { ctx, calls } = createMockExecuteCtx({
			tagName: 'Sem cor',
			tagColor: '',
			tagIsActive: false,
		});
		await executeTagOperation(ctx, 'createTag', 0);
		assert.deepEqual(calls[0].body, { tag: 'Sem cor', isActive: false });
	}
	// updateTag parcial e rejeição de payload vazio
	{
		const { ctx, calls } = createMockExecuteCtx({
			tagId: 12,
			tagUpdateFields: { isActive: false },
		});
		await executeTagOperation(ctx, 'updateTag', 0);
		assert.equal(calls[0].method, 'PUT');
		assert.equal(calls[0].url, 'https://api.exemplo.com/v1/api/tags/12');
		assert.deepEqual(calls[0].body, { isActive: false });
	}
	{
		const { ctx } = createMockExecuteCtx({ tagId: '12', tagUpdateFields: {} });
		await assert.rejects(executeTagOperation(ctx, 'updateTag', 0), /Informe ao menos um campo/);
	}
	// getTag e deleteTag aceitam tagId numérico vindo de expressão
	{
		const { ctx, calls } = createMockExecuteCtx({ tagId: 42 });
		await executeTagOperation(ctx, 'getTag', 0);
		await executeTagOperation(ctx, 'deleteTag', 0);
		assert.equal(calls[0].method, 'GET');
		assert.equal(calls[0].url, 'https://api.exemplo.com/v1/api/tags/42');
		assert.equal(calls[1].method, 'DELETE');
		assert.equal(calls[1].url, 'https://api.exemplo.com/v1/api/tags/42');
	}
});

test('executeInstagramOperation executa respostas em comentários corretamente', async () => {
	{
		const { ctx, calls } = createMockExecuteCtx({
			commentId: 9000000000000002,
			instagramMessage: 'Obrigado pelo comentário!',
		});
		await executeInstagramOperation(ctx, 'replyComment', 0);
		assert.equal(calls[0].method, 'POST');
		assert.equal(calls[0].url, 'https://api.exemplo.com/v1/api/instagram/comment/reply');
		assert.deepEqual(calls[0].body, {
			commentId: '9000000000000002',
			message: 'Obrigado pelo comentário!',
		});
	}
	{
		const { ctx, calls } = createMockExecuteCtx({
			commentId: '9000000000000002',
			instagramMessage: 'Te mandei os detalhes aqui no Direct!',
		});
		await executeInstagramOperation(ctx, 'privateReplyComment', 0);
		assert.equal(calls[0].method, 'POST');
		assert.equal(calls[0].url, 'https://api.exemplo.com/v1/api/instagram/comment/private-reply');
		assert.deepEqual(calls[0].body, {
			commentId: '9000000000000002',
			message: 'Te mandei os detalhes aqui no Direct!',
		});
	}
	{
		const { ctx } = createMockExecuteCtx({ commentId: '', instagramMessage: 'Oi' });
		await assert.rejects(executeInstagramOperation(ctx, 'replyComment', 0), /ID do Comentário/);
	}
	{
		const { ctx } = createMockExecuteCtx({ commentId: '123', instagramMessage: '   ' });
		await assert.rejects(executeInstagramOperation(ctx, 'privateReplyComment', 0), /texto da mensagem/);
	}
});

test('whazingApiRequest com formData converte resposta string JSON em objeto', async () => {
	{
		const { ctx } = createMockExecuteCtx({}, { mockResponse: '{"imageUrl":"/uploads/foto.jpg","id":10}' });
		const res = await whazingApiRequest.call(ctx, 'POST', '/catalog/products/images', {}, {}, undefined, {}, undefined, {
			image: { value: Buffer.from('img') },
		});
		assert.deepEqual(res, { imageUrl: '/uploads/foto.jpg', id: 10 });
	}
	{
		const { ctx } = createMockExecuteCtx({}, { mockResponse: 'OK' });
		const res = await whazingApiRequest.call(ctx, 'POST', '/catalog/products/images', {}, {}, undefined, {}, undefined, {
			image: { value: Buffer.from('img') },
		});
		assert.deepEqual(res, { data: 'OK' });
	}
});

test('Whazing.execute corrige payloads de PixButton, RequestPayment, Carrossel, Templates, CRM, TicketNote, Admin e 204', async () => {
	const node = new Whazing();

	// 1. sendRequestPaymentPlus: preserva footer string e não injeta contents.body
	{
		const { ctx, calls } = createMockExecuteCtx({
			resource: 'msgPlus',
			operation: 'sendRequestPaymentPlus',
			number: '5511999999999',
			amount: 199.99,
			body: 'Pedido #123 pronto',
			pixKey: '00000000000',
			pixName: 'Empresa Teste',
			pixType: 'CPF',
			paymentTitle: 'Detalhes',
			itemName: 'Plano Ouro',
			footer: 'Loja Exemplo',
		});
		await node.execute.call(ctx);
		const contents = calls[0].body.contents;
		assert.equal(contents.footer, 'Loja Exemplo');
		assert.equal(contents.body, undefined);
		assert.equal(contents.text, 'Pedido #123 pronto');
	}

	// 2. sendPixButtonPlus: não injeta contents.body
	{
		const { ctx, calls } = createMockExecuteCtx({
			resource: 'msgPlus',
			operation: 'sendPixButtonPlus',
			number: '5511999999999',
			pixKey: '11999999999',
			pixName: 'Loja',
			pixType: 'PHONE',
		});
		await node.execute.call(ctx);
		const contents = calls[0].body.contents;
		assert.equal(contents.body, undefined);
		assert.equal(contents.pixKey, '11999999999');
	}

	// 3. sendCarouselPlus: envia choices e suporta botão copy (copyText)
	{
		const { ctx, calls } = createMockExecuteCtx({
			resource: 'msgPlus',
			operation: 'sendCarouselPlus',
			number: '5511999999999',
			body: 'Destaques',
			carouselItems: {
				itemValues: [
					{
						text: 'Cupom',
						image: 'data:image/png;base64,AAA',
						buttons: {
							buttonValues: [
								{ itemBtnType: 'reply', displayText: 'Comprar', value: 'BUY_1' },
								{ itemBtnType: 'copy', displayText: 'Copiar Cupom', value: 'DESC20' },
							],
						},
					},
				],
			},
		});
		await node.execute.call(ctx);
		const item = calls[0].body.contents.items[0];
		assert.equal(item.buttons, undefined);
		assert.deepEqual(item.choices, [
			{ displayText: 'Comprar', type: 'reply', id: 'BUY_1' },
			{ displayText: 'Copiar Cupom', type: 'copy', copyText: 'DESC20' },
		]);
	}

	// 4. sendTemplateParams: omite parameter_name quando vazio e inclui quando preenchido
	{
		const { ctx, calls } = createMockExecuteCtx({
			resource: 'msgOfficial',
			operation: 'sendTemplateParams',
			number: '5511999999999',
			templateName: 'aviso_pedido',
			languageCode: 'pt_BR',
			templateComponents: {
				componentValues: [
					{
						componentType: 'body',
						parameters: {
							parameterValues: [
								{ parameterType: 'text', parameter_name: '', text: '12345' },
								{ parameterType: 'text', parameter_name: 'cliente', text: 'Maria' },
							],
						},
					},
				],
			},
		});
		await node.execute.call(ctx);
		const paramsSent = calls[0].body.contents.components[0].parameters;
		assert.deepEqual(paramsSent[0], { type: 'text', text: '12345' });
		assert.equal(Object.prototype.hasOwnProperty.call(paramsSent[0], 'parameter_name'), false);
		assert.deepEqual(paramsSent[1], { type: 'text', parameter_name: 'cliente', text: 'Maria' });
	}

	// 5. contact -> setCrm rejeita '' mas aceita '0'
	{
		const { ctx } = createMockExecuteCtx({
			resource: 'contact',
			operation: 'setCrm',
			contactId: '10',
			valueId: '',
		});
		await assert.rejects(node.execute.call(ctx), /etapa do CRM/);
	}
	{
		const { ctx, calls } = createMockExecuteCtx({
			resource: 'contact',
			operation: 'setCrm',
			contactId: '10',
			valueId: '0',
		});
		await node.execute.call(ctx);
		assert.deepEqual(calls[0].body, { contactId: 10, crm: 0 });
	}

	// 6. ticketNote -> getNote aceita noteId numérico (123) sem TypeError
	{
		const { ctx, calls } = createMockExecuteCtx({
			resource: 'ticketNote',
			operation: 'getNote',
			noteId: 123,
		});
		await node.execute.call(ctx);
		assert.equal(calls[0].url, 'https://api.exemplo.com/v1/api/ticketnote/123');
	}

	// 7. admin -> addMonth bloqueia tenantId numérico 1 (administrador global)
	{
		const { ctx } = createMockExecuteCtx({
			resource: 'admin',
			operation: 'addMonth',
			tenantId: 1,
		});
		await assert.rejects(node.execute.call(ctx), /administrador global/);
	}

	// 8. Resposta 204 (undefined) normalizada para { success: true } preservando envelope v1.x de returnJsonArray
	{
		const { ctx } = createMockExecuteCtx(
			{
				resource: 'tag',
				operation: 'deleteTag',
				tagId: '7',
			},
			{ mockResponse: undefined },
		);
		const result = await node.execute.call(ctx);
		assert.deepEqual(result, [[{ json: { json: { success: true } }, pairedItem: { item: 0 } }]]);
	}

	// 9. Carrossel com URL e Binário convertidos automaticamente para data URI Base64
	{
		const { ctx, calls } = createMockExecuteCtx({
			resource: 'msgPlus',
			operation: 'sendCarouselPlus',
			number: '5511999999999',
			body: 'Ofertas',
			carouselItems: {
				itemValues: [
					{ text: 'Via URL', imageSource: 'url', imageUrl: 'https://exemplo.com/foto.jpg' },
					{ text: 'Via Binário', imageSource: 'binary', binaryPropertyName: 'foto' },
				],
			},
		});
		await node.execute.call(ctx);
		const items = calls[0].body.contents.items;
		assert.equal(items[0].image, `data:image/jpeg;base64,${Buffer.from('IMG_URL_BYTES').toString('base64')}`);
		assert.equal(items[1].image, `data:image/png;base64,${Buffer.from('PNG_BIN').toString('base64')}`);
	}

	// 10. Sticker via URL envia multipart/form-data com buffer baixado
	{
		const { ctx, calls } = createMockExecuteCtx({
			resource: 'msgBaileys',
			operation: 'sendSticker',
			number: '5511999999999',
			stickerSendMethod: 'url',
			stickerMediaUrl: 'https://exemplo.com/fig.webp',
		});
		await node.execute.call(ctx);
		assert.match(calls[0].headers['Content-Type'], /^multipart\/form-data; boundary=/);
		const multipartText = Buffer.from(calls[0].body).toString('utf8');
		assert.match(multipartText, /name="sticker"\r\n\r\ntrue/);
		assert.match(multipartText, /name="number"\r\n\r\n5511999999999/);
		assert.match(multipartText, /name="media"; filename="fig\.webp"[\s\S]*IMG_URL_BYTES/);
	}
});
