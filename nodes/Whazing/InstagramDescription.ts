/* eslint-disable n8n-nodes-base/node-param-operation-option-action-miscased */
import { INodeProperties } from 'n8n-workflow';

export const instagramOperations: INodeProperties[] = [
	{
		displayName: 'Operação',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['instagram'] } },
		options: [
			{
				name: 'Enviar Mensagem Privada Ao Comentário',
				value: 'privateReplyComment',
				action: 'Enviar mensagem privada (Direct) para quem comentou',
			},
			{
				name: 'Responder Comentário (Público)',
				value: 'replyComment',
				action: 'Publicar resposta pública no comentário do Instagram',
			},
		],
		default: 'replyComment',
	},
];

export const instagramFields: INodeProperties[] = [
	{
		displayName: 'ID Do Comentário',
		name: 'commentId',
		type: 'string',
		required: true,
		displayOptions: {
			show: {
				resource: ['instagram'],
				operation: ['replyComment', 'privateReplyComment'],
			},
		},
		default: '',
		placeholder: '9000000000000002',
		description: 'ID do comentário no Instagram (mesmo commentId recebido no webhook)',
	},
	{
		displayName: 'Mensagem',
		name: 'instagramMessage',
		type: 'string',
		typeOptions: { rows: 3 },
		required: true,
		displayOptions: {
			show: {
				resource: ['instagram'],
				operation: ['replyComment', 'privateReplyComment'],
			},
		},
		default: '',
		placeholder: 'Obrigado pelo comentário!',
		description:
			'Texto da resposta pública ou da mensagem privada no Direct (na mensagem privada, a Meta permite apenas 1 envio em até 7 dias)',
	},
];
