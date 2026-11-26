import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { formatPhoneNumber, translateApiError } = require('../dist/nodes/Whazing/GenericFunctions.js');
const { whazingDescription } = require('../dist/nodes/Whazing/WhazingDescription.js');

test('formatPhoneNumber formata números brasileiros e internacionais corretamente', () => {
	assert.equal(formatPhoneNumber('11 9 9999-9999'), '5511999999999');
	assert.equal(formatPhoneNumber('(11) 9999-9999'), '551199999999');
	assert.equal(formatPhoneNumber('5511999999999'), '5511999999999');
	assert.equal(formatPhoneNumber('+1 (347) 878-5374'), '13478785374');
	assert.equal(formatPhoneNumber(''), '');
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
});

test('whazingDescription contém todos os recursos, novas operações e zero textos corrompidos', () => {
	const resourceProp = whazingDescription.find((p) => p.name === 'resource');
	assert.ok(resourceProp, 'Propriedade resource deve existir');
	const resourceValues = resourceProp.options.map((o) => o.value);
	assert.ok(resourceValues.includes('catalog'), 'Recurso catalog deve existir');
	assert.ok(resourceValues.includes('charge'), 'Recurso charge deve existir');
	assert.equal(resourceValues.length, 16);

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
});
