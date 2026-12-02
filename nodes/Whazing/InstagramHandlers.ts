import { IExecuteFunctions, NodeOperationError } from 'n8n-workflow';
import { whazingApiRequest } from './GenericFunctions';

function getStr(ctx: IExecuteFunctions, name: string, i: number, fallback = ''): string {
	return String(ctx.getNodeParameter(name, i, fallback) ?? fallback).trim();
}

export async function executeInstagramOperation(
	ctx: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<unknown> {
	if (operation === 'replyComment' || operation === 'privateReplyComment') {
		const commentId = getStr(ctx, 'commentId', i);
		if (!commentId) {
			throw new NodeOperationError(ctx.getNode(), 'Informe o ID do Comentário do Instagram.', {
				itemIndex: i,
			});
		}

		const message = getStr(ctx, 'instagramMessage', i);
		if (!message) {
			throw new NodeOperationError(ctx.getNode(), 'Informe o texto da mensagem.', {
				itemIndex: i,
			});
		}

		const endpoint =
			operation === 'replyComment'
				? '/instagram/comment/reply'
				: '/instagram/comment/private-reply';

		return whazingApiRequest.call(ctx, 'POST', endpoint, { commentId, message });
	}

	throw new NodeOperationError(
		ctx.getNode(),
		`Operação "${operation}" não reconhecida para o recurso "instagram".`,
		{ itemIndex: i },
	);
}
