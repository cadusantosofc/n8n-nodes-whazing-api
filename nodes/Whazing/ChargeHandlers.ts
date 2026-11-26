import { IDataObject, IExecuteFunctions, NodeOperationError } from 'n8n-workflow';
import { formatPhoneNumber, whazingApiRequest } from './GenericFunctions';

function getStr(ctx: IExecuteFunctions, name: string, i: number, fallback = ''): string {
	return String(ctx.getNodeParameter(name, i, fallback) ?? fallback).trim();
}

function extractChargeItems(ctx: IExecuteFunctions, i: number): IDataObject[] {
	const raw = ctx.getNodeParameter('chargeItems', i, { itemValues: [] }) as IDataObject;
	const list = (raw.itemValues as IDataObject[]) || [];
	return list.map((item) => ({
		description: String(item.description || '').trim(),
		quantity: Number(item.quantity ?? 1),
		unitPrice: Number(item.unitPrice ?? 0),
	}));
}

function buildChargeListQuery(filters: IDataObject): IDataObject {
	const qs: IDataObject = {};
	for (const key of [
		'status',
		'contactId',
		'ticketId',
		'recurrenceId',
		'createdByUserId',
		'from',
		'to',
		'periodField',
		'sortBy',
	]) {
		if (filters[key] !== undefined && filters[key] !== '') {
			qs[key] = filters[key];
		}
	}
	if (filters.number) qs.number = formatPhoneNumber(String(filters.number));
	if (filters.excludeQuote !== undefined) qs.excludeQuote = Boolean(filters.excludeQuote);
	if (filters.descending !== undefined) qs.descending = Boolean(filters.descending);
	if (filters.page) qs.page = Number(filters.page);
	if (filters.rowsPerPage) qs.rowsPerPage = Number(filters.rowsPerPage);
	return qs;
}

export async function executeChargeOperation(
	ctx: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<unknown> {
	if (operation === 'listCharges') {
		const filters = ctx.getNodeParameter('chargeFilters', i, {}) as IDataObject;
		return whazingApiRequest.call(ctx, 'GET', '/charges', {}, buildChargeListQuery(filters));
	}

	if (operation === 'createCharge') {
		const items = extractChargeItems(ctx, i);
		if (items.length === 0) {
			throw new NodeOperationError(ctx.getNode(), 'Informe ao menos um item na cobrança.', {
				itemIndex: i,
			});
		}

		const contactId = getStr(ctx, 'chargeContactId', i);
		const numberRaw = getStr(ctx, 'chargeNumber', i);
		const ticketId = getStr(ctx, 'chargeTicketId', i);

		if (!contactId && !numberRaw && !ticketId) {
			throw new NodeOperationError(
				ctx.getNode(),
				'Informe o ID do Contato, o Número do WhatsApp ou o ID do Ticket para criar a cobrança.',
				{ itemIndex: i },
			);
		}

		const body: IDataObject = {
			status: ctx.getNodeParameter('chargeStatus', i, 'draft') as string,
			items,
		};
		if (contactId) body.contactId = isNaN(Number(contactId)) ? contactId : Number(contactId);
		else if (ticketId) body.ticketId = isNaN(Number(ticketId)) ? ticketId : Number(ticketId);
		else body.number = formatPhoneNumber(numberRaw);

		const description = getStr(ctx, 'chargeDescription', i);
		const dueDate = getStr(ctx, 'chargeDueDate', i);
		const validUntil = getStr(ctx, 'chargeValidUntil', i);
		const internalNotes = getStr(ctx, 'chargeInternalNotes', i);

		if (description) body.description = description;
		if (dueDate) body.dueDate = dueDate;
		if (validUntil) body.validUntil = validUntil;
		if (internalNotes) body.internalNotes = internalNotes;

		return whazingApiRequest.call(ctx, 'POST', '/charges', body);
	}

	if (operation === 'getCharge') {
		const chargeId = getStr(ctx, 'chargeId', i);
		return whazingApiRequest.call(ctx, 'GET', `/charges/${chargeId}`);
	}

	if (operation === 'updateCharge') {
		const chargeId = getStr(ctx, 'chargeId', i);
		const items = extractChargeItems(ctx, i);
		if (items.length === 0) {
			throw new NodeOperationError(ctx.getNode(), 'Informe ao menos um item ao editar a cobrança.', {
				itemIndex: i,
			});
		}

		const body: IDataObject = {
			items,
			discount: Number(ctx.getNodeParameter('chargeDiscount', i, 0)),
			surcharge: Number(ctx.getNodeParameter('chargeSurcharge', i, 0)),
		};

		const description = getStr(ctx, 'chargeDescription', i);
		const dueDate = getStr(ctx, 'chargeDueDate', i);
		const internalNotes = getStr(ctx, 'chargeInternalNotes', i);

		if (description) body.description = description;
		if (dueDate) body.dueDate = dueDate;
		if (internalNotes) body.internalNotes = internalNotes;

		return whazingApiRequest.call(ctx, 'PUT', `/charges/${chargeId}`, body);
	}

	if (operation === 'listPaymentOptions') {
		const baseTotal = getStr(ctx, 'baseTotal', i, '100.00');
		const qs: IDataObject = {};
		if (baseTotal) qs.baseTotal = baseTotal;
		return whazingApiRequest.call(ctx, 'GET', '/charges/payment-options', {}, qs);
	}

	if (operation === 'generatePaymentLink') {
		const chargeId = getStr(ctx, 'chargeId', i);
		return whazingApiRequest.call(ctx, 'POST', `/charges/${chargeId}/payment-link`, {});
	}

	if (operation === 'sendCharge') {
		const chargeId = getStr(ctx, 'chargeId', i);
		const message = getStr(ctx, 'chargeSendMessage', i);
		const useButton = ctx.getNodeParameter('chargeUseButton', i, false) as boolean;
		const body: IDataObject = { useButton };
		if (message) body.message = message;
		return whazingApiRequest.call(ctx, 'POST', `/charges/${chargeId}/send`, body);
	}

	if (operation === 'settleCharge') {
		const chargeId = getStr(ctx, 'chargeId', i);
		const paidAt = getStr(ctx, 'settlePaidAt', i);
		const method = getStr(ctx, 'settleMethod', i, 'pix');
		const note = getStr(ctx, 'settleNote', i);
		const body: IDataObject = {};
		if (paidAt) body.paidAt = paidAt;
		if (method) body.method = method;
		if (note) body.note = note;
		return whazingApiRequest.call(ctx, 'POST', `/charges/${chargeId}/settle`, body);
	}

	if (operation === 'cancelCharge') {
		const chargeId = getStr(ctx, 'chargeId', i);
		const reason = getStr(ctx, 'cancelReason', i);
		const body: IDataObject = {};
		if (reason) body.reason = reason;
		return whazingApiRequest.call(ctx, 'POST', `/charges/${chargeId}/cancel`, body);
	}

	if (operation === 'convertQuote') {
		const chargeId = getStr(ctx, 'chargeId', i);
		const dueDate = getStr(ctx, 'chargeDueDate', i);
		const body: IDataObject = {};
		if (dueDate) body.dueDate = dueDate;
		return whazingApiRequest.call(ctx, 'POST', `/charges/${chargeId}/convert`, body);
	}

	if (operation === 'listChargeEvents') {
		const chargeId = getStr(ctx, 'chargeId', i);
		return whazingApiRequest.call(ctx, 'GET', `/charges/${chargeId}/events`);
	}

	if (operation === 'listChargePayments') {
		const chargeId = getStr(ctx, 'chargeId', i);
		return whazingApiRequest.call(ctx, 'GET', `/charges/${chargeId}/payments`);
	}

	if (operation === 'previewChargeNotice') {
		const chargeId = getStr(ctx, 'chargeId', i);
		const kind = ctx.getNodeParameter('noticeKind', i, 'reminder') as string;
		return whazingApiRequest.call(ctx, 'GET', `/charges/${chargeId}/notices/preview`, {}, { kind });
	}

	if (operation === 'sendChargeNotice') {
		const chargeId = getStr(ctx, 'chargeId', i);
		const kind = ctx.getNodeParameter('noticeKind', i, 'reminder') as string;
		return whazingApiRequest.call(ctx, 'POST', `/charges/${chargeId}/notices`, { kind });
	}

	if (operation === 'listRecurrences') {
		const filters = ctx.getNodeParameter('chargeFilters', i, {}) as IDataObject;
		return whazingApiRequest.call(
			ctx,
			'GET',
			'/charges/recurrences',
			{},
			buildChargeListQuery(filters),
		);
	}

	if (operation === 'createRecurrence' || operation === 'updateRecurrence') {
		const items = extractChargeItems(ctx, i);
		if (items.length === 0) {
			throw new NodeOperationError(ctx.getNode(), 'Informe ao menos um item na recorrência.', {
				itemIndex: i,
			});
		}

		const body: IDataObject = {
			frequency: ctx.getNodeParameter('recurrenceFrequency', i, 'monthly') as string,
			startDate: getStr(ctx, 'recurrenceStartDate', i),
			dueDay: Number(ctx.getNodeParameter('recurrenceDueDay', i, 10)),
			generateAs: ctx.getNodeParameter('recurrenceGenerateAs', i, 'open') as string,
			items,
		};

		const description = getStr(ctx, 'chargeDescription', i);
		if (description) body.description = description;

		if (operation === 'createRecurrence') {
			const contactId = getStr(ctx, 'chargeContactId', i);
			if (!contactId) {
				throw new NodeOperationError(
					ctx.getNode(),
					'Informe o ID do Contato para criar a recorrência.',
					{ itemIndex: i },
				);
			}
			body.contactId = isNaN(Number(contactId)) ? contactId : Number(contactId);
			return whazingApiRequest.call(ctx, 'POST', '/charges/recurrences', body);
		}

		const recurrenceId = getStr(ctx, 'recurrenceId', i);
		return whazingApiRequest.call(ctx, 'PUT', `/charges/recurrences/${recurrenceId}`, body);
	}

	if (operation === 'getRecurrence') {
		const recurrenceId = getStr(ctx, 'recurrenceId', i);
		return whazingApiRequest.call(ctx, 'GET', `/charges/recurrences/${recurrenceId}`);
	}

	if (operation === 'listRecurrenceCharges') {
		const recurrenceId = getStr(ctx, 'recurrenceId', i);
		const filters = ctx.getNodeParameter('chargeFilters', i, {}) as IDataObject;
		const qs: IDataObject = {};
		if (filters.page) qs.page = Number(filters.page);
		if (filters.rowsPerPage) qs.rowsPerPage = Number(filters.rowsPerPage);
		return whazingApiRequest.call(
			ctx,
			'GET',
			`/charges/recurrences/${recurrenceId}/charges`,
			{},
			qs,
		);
	}

	if (operation === 'pauseRecurrence') {
		const recurrenceId = getStr(ctx, 'recurrenceId', i);
		return whazingApiRequest.call(ctx, 'POST', `/charges/recurrences/${recurrenceId}/pause`, {});
	}

	if (operation === 'resumeRecurrence') {
		const recurrenceId = getStr(ctx, 'recurrenceId', i);
		return whazingApiRequest.call(ctx, 'POST', `/charges/recurrences/${recurrenceId}/resume`, {});
	}

	if (operation === 'finishRecurrence') {
		const recurrenceId = getStr(ctx, 'recurrenceId', i);
		return whazingApiRequest.call(ctx, 'POST', `/charges/recurrences/${recurrenceId}/finish`, {});
	}

	throw new NodeOperationError(
		ctx.getNode(),
		`Operação "${operation}" não reconhecida para o recurso "charge".`,
		{ itemIndex: i },
	);
}
