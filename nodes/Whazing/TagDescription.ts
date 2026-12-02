/* eslint-disable n8n-nodes-base/node-param-description-boolean-without-whether */
import { INodeProperties } from 'n8n-workflow';

export const tagOperations: INodeProperties[] = [
	{
		displayName: 'Operação',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['tag'] } },
		options: [
			{ name: 'Atualizar Etiqueta', value: 'updateTag', action: 'Atualizar etiqueta' },
			{ name: 'Consultar Etiqueta', value: 'getTag',    action: 'Consultar etiqueta por ID' },
			{ name: 'Criar Etiqueta',     value: 'createTag', action: 'Criar etiqueta' },
			{ name: 'Excluir Etiqueta',   value: 'deleteTag', action: 'Excluir etiqueta' },
			{ name: 'Listar Etiquetas',   value: 'listTags',  action: 'Listar etiquetas da empresa' },
		],
		default: 'listTags',
	},
];

export const tagFields: INodeProperties[] = [
	{
		displayName: 'ID Da Etiqueta',
		name: 'tagId',
		type: 'string',
		required: true,
		displayOptions: {
			show: {
				resource: ['tag'],
				operation: ['getTag', 'updateTag', 'deleteTag'],
			},
		},
		default: '',
		placeholder: '1',
		description: 'ID numérico da etiqueta',
	},
	{
		displayName: 'Filtrar Por Status',
		name: 'tagStatusFilter',
		type: 'options',
		displayOptions: {
			show: {
				resource: ['tag'],
				operation: ['listTags'],
			},
		},
		options: [
			{ name: 'Apenas Ativas',   value: 'true' },
			{ name: 'Apenas Inativas', value: 'false' },
			{ name: 'Todas',           value: '' },
		],
		default: '',
		description: 'Filtra etiquetas ativas, inativas ou retorna todas',
	},
	{
		displayName: 'Nome Da Etiqueta',
		name: 'tagName',
		type: 'string',
		required: true,
		displayOptions: {
			show: {
				resource: ['tag'],
				operation: ['createTag'],
			},
		},
		default: '',
		placeholder: 'Lead quente',
		description: 'Nome da etiqueta (campo "tag" na API; único por empresa, ignorando maiúsculas e acentos)',
	},
	{
		displayName: 'Cor (Hex)',
		name: 'tagColor',
		type: 'color',
		displayOptions: {
			show: {
				resource: ['tag'],
				operation: ['createTag'],
			},
		},
		default: '',
		placeholder: '#FF8800',
		description: 'Cor em hexadecimal (opcional; padrão #ffffff se omitido)',
	},
	{
		displayName: 'Ativa',
		name: 'tagIsActive',
		type: 'boolean',
		displayOptions: {
			show: {
				resource: ['tag'],
				operation: ['createTag'],
			},
		},
		default: true,
		description: 'Define se a etiqueta é criada ativa',
	},
	{
		displayName: 'Campos Da Etiqueta',
		name: 'tagUpdateFields',
		type: 'collection',
		placeholder: 'Adicionar campo',
		displayOptions: {
			show: {
				resource: ['tag'],
				operation: ['updateTag'],
			},
		},
		default: {},
		description: 'Atualização parcial: apenas os campos adicionados são enviados e alterados',
		options: [
			{
				displayName: 'Ativa',
				name: 'isActive',
				type: 'boolean',
				default: true,
				description: 'Define se a etiqueta está ativa ou inativa',
			},
			{
				displayName: 'Cor (Hex)',
				name: 'color',
				type: 'color',
				default: '',
				placeholder: '#1565C0',
				description: 'Nova cor da etiqueta em hexadecimal',
			},
			{
				displayName: 'Nome Da Etiqueta',
				name: 'tag',
				type: 'string',
				default: '',
				placeholder: 'Lead morno',
				description: 'Novo nome da etiqueta (único por empresa)',
			},
		],
	},
];
