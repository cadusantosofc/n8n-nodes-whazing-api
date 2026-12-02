import { IDataObject, IExecuteFunctions, NodeOperationError } from 'n8n-workflow';
import { whazingApiRequest } from './GenericFunctions';

function getStr(ctx: IExecuteFunctions, name: string, i: number, fallback = ''): string {
	return String(ctx.getNodeParameter(name, i, fallback) ?? fallback).trim();
}

export async function executeTagOperation(
	ctx: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<unknown> {
	if (operation === 'listTags') {
		const statusFilter = getStr(ctx, 'tagStatusFilter', i);
		const qs: IDataObject = {};
		if (statusFilter === 'true' || statusFilter === 'false') {
			qs.isActive = statusFilter;
		}
		return whazingApiRequest.call(ctx, 'GET', '/tags', {}, qs);
	}

	if (operation === 'createTag') {
		const tag = getStr(ctx, 'tagName', i);
		if (!tag) {
			throw new NodeOperationError(ctx.getNode(), 'Informe o nome da etiqueta.', { itemIndex: i });
		}
		const color = getStr(ctx, 'tagColor', i);
		const isActive = Boolean(ctx.getNodeParameter('tagIsActive', i, true));
		const body: IDataObject = { tag, isActive };
		if (color) body.color = color;
		return whazingApiRequest.call(ctx, 'POST', '/tags', body);
	}

	if (operation === 'getTag') {
		const tagId = getStr(ctx, 'tagId', i);
		if (!tagId) {
			throw new NodeOperationError(ctx.getNode(), 'Informe o ID da Etiqueta.', { itemIndex: i });
		}
		return whazingApiRequest.call(ctx, 'GET', `/tags/${encodeURIComponent(tagId)}`);
	}

	if (operation === 'updateTag') {
		const tagId = getStr(ctx, 'tagId', i);
		if (!tagId) {
			throw new NodeOperationError(ctx.getNode(), 'Informe o ID da Etiqueta.', { itemIndex: i });
		}
		const fields = ctx.getNodeParameter('tagUpdateFields', i, {}) as IDataObject;
		const body: IDataObject = {};

		if (fields.tag !== undefined) {
			const trimmed = String(fields.tag ?? '').trim();
			if (!trimmed) {
				throw new NodeOperationError(ctx.getNode(), 'O nome da etiqueta não pode ficar vazio.', {
					itemIndex: i,
				});
			}
			body.tag = trimmed;
		}
		if (fields.color !== undefined) {
			const trimmed = String(fields.color ?? '').trim();
			if (trimmed) body.color = trimmed;
		}
		if (fields.isActive !== undefined) {
			body.isActive = Boolean(fields.isActive);
		}

		if (Object.keys(body).length === 0) {
			throw new NodeOperationError(
				ctx.getNode(),
				'Informe ao menos um campo (nome, cor ou status ativo) para atualizar a etiqueta.',
				{ itemIndex: i },
			);
		}

		return whazingApiRequest.call(ctx, 'PUT', `/tags/${encodeURIComponent(tagId)}`, body);
	}

	if (operation === 'deleteTag') {
		const tagId = getStr(ctx, 'tagId', i);
		if (!tagId) {
			throw new NodeOperationError(ctx.getNode(), 'Informe o ID da Etiqueta.', { itemIndex: i });
		}
		return whazingApiRequest.call(ctx, 'DELETE', `/tags/${encodeURIComponent(tagId)}`);
	}

	throw new NodeOperationError(
		ctx.getNode(),
		`Operação "${operation}" não reconhecida para o recurso "tag".`,
		{ itemIndex: i },
	);
}
