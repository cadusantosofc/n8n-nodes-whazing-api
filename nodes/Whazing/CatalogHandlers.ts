import { IDataObject, IExecuteFunctions, NodeOperationError } from 'n8n-workflow';
import {
	decodeBase64Input,
	downloadFileFromUrl,
	IMediaPart,
	whazingApiRequest,
} from './GenericFunctions';

function getStr(ctx: IExecuteFunctions, name: string, i: number, fallback = ''): string {
	return String(ctx.getNodeParameter(name, i, fallback) ?? fallback).trim();
}

function parseIdList(raw: unknown): number[] {
	if (Array.isArray(raw)) {
		return raw.map((v) => Number(String(v).trim())).filter((n) => !isNaN(n) && n > 0);
	}
	if (typeof raw !== 'string' || !raw.trim()) return [];
	return raw
		.split(',')
		.map((s) => Number(s.trim()))
		.filter((n) => !isNaN(n) && n > 0);
}

function buildProductQuery(filters: IDataObject): IDataObject {
	const qs: IDataObject = {};
	if (filters.search) qs.search = filters.search;
	if (filters.category) qs.category = filters.category;
	if (filters.collectionId !== undefined && filters.collectionId !== '') {
		qs.collectionId = Number(filters.collectionId);
	}
	if (filters.isHidden === 'true') qs.isHidden = true;
	else if (filters.isHidden === 'false') qs.isHidden = false;
	if (filters.sortBy) qs.sortBy = filters.sortBy;
	if (filters.descending !== undefined) qs.descending = filters.descending;
	if (filters.page) qs.page = filters.page;
	if (filters.rowsPerPage) qs.rowsPerPage = filters.rowsPerPage;
	return qs;
}

export async function executeCatalogOperation(
	ctx: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<unknown> {
	if (operation === 'listCatalogs') {
		return whazingApiRequest.call(ctx, 'GET', '/catalog/catalogs');
	}

	if (operation === 'getCatalog') {
		const catalogId = getStr(ctx, 'catalogId', i);
		return whazingApiRequest.call(ctx, 'GET', `/catalog/catalogs/${catalogId}`);
	}

	if (operation === 'updateCatalog') {
		const catalogId = getStr(ctx, 'catalogId', i);
		const fields = ctx.getNodeParameter('catalogUpdateFields', i, {}) as IDataObject;
		const body: IDataObject = {};
		if (fields.title !== undefined) body.title = fields.title;
		if (fields.primaryColor !== undefined) body.primaryColor = fields.primaryColor;
		if (fields.logoUrl !== undefined) {
			body.logoUrl = fields.logoUrl === '' ? null : fields.logoUrl;
		}
		const company: IDataObject = {};
		if (fields.companyName !== undefined) company.name = fields.companyName;
		if (fields.companyWhatsapp !== undefined) company.whatsapp = fields.companyWhatsapp;
		if (fields.companyEmail !== undefined) company.email = fields.companyEmail;
		if (Object.keys(company).length > 0) body.company = company;
		return whazingApiRequest.call(ctx, 'PUT', `/catalog/catalogs/${catalogId}`, body);
	}

	if (operation === 'listCatalogProducts') {
		const catalogId = getStr(ctx, 'catalogId', i);
		const filters = ctx.getNodeParameter('productFilters', i, {}) as IDataObject;
		return whazingApiRequest.call(
			ctx,
			'GET',
			`/catalog/catalogs/${catalogId}/products`,
			{},
			buildProductQuery(filters),
		);
	}

	if (operation === 'listProducts') {
		const filters = ctx.getNodeParameter('productFilters', i, {}) as IDataObject;
		return whazingApiRequest.call(ctx, 'GET', '/catalog/products', {}, buildProductQuery(filters));
	}

	if (operation === 'uploadProductImage') {
		const method = getStr(ctx, 'uploadImageMethod', i, 'binary');
		let imagePart: IMediaPart;
		if (method === 'url') {
			const url = getStr(ctx, 'productImageUrl', i);
			const downloaded = await downloadFileFromUrl(ctx, url, 'produto.jpg', 'image/jpeg');
			imagePart = {
				value: downloaded.buffer,
				options: { filename: downloaded.fileName, contentType: downloaded.contentType },
			};
		} else if (method === 'base64') {
			const b64 = getStr(ctx, 'productImageBase64', i);
			const decoded = decodeBase64Input(b64, 'image/jpeg', 'produto.jpg');
			imagePart = {
				value: decoded.buffer,
				options: { filename: decoded.fileName, contentType: decoded.contentType },
			};
		} else {
			const binaryPropertyName = getStr(ctx, 'binaryPropertyName', i, 'data');
			const binaryData = ctx.helpers.assertBinaryData(i, binaryPropertyName);
			imagePart = {
				value: await ctx.helpers.getBinaryDataBuffer(i, binaryPropertyName),
				options: {
					filename: binaryData.fileName || 'produto.jpg',
					contentType: binaryData.mimeType || 'image/jpeg',
				},
			};
		}
		const formData: IDataObject = { image: imagePart };
		return whazingApiRequest.call(ctx, 'POST', '/catalog/products/images', {}, {}, undefined, {}, undefined, formData);
	}

	if (operation === 'createProduct') {
		const name = getStr(ctx, 'productName', i);
		const price = getStr(ctx, 'productPrice', i);
		const fields = ctx.getNodeParameter('productFields', i, {}) as IDataObject;
		const body: IDataObject = { name, price };
		for (const key of [
			'description',
			'sku',
			'salePrice',
			'currency',
			'link',
			'category',
			'brand',
			'availability',
			'imageUrl',
		]) {
			if (fields[key] !== undefined && fields[key] !== '') body[key] = fields[key];
		}
		if (fields.stock !== undefined) body.stock = Number(fields.stock);
		if (fields.isHidden !== undefined) body.isHidden = Boolean(fields.isHidden);
		if (typeof fields.extraImages === 'string' && fields.extraImages.trim()) {
			body.extraImages = fields.extraImages
				.split(',')
				.map((s) => s.trim())
				.filter(Boolean);
		}
		const collectionIds = parseIdList(fields.collectionIds);
		if (collectionIds.length > 0) body.collectionIds = collectionIds;
		return whazingApiRequest.call(ctx, 'POST', '/catalog/products', body);
	}

	if (operation === 'getProduct') {
		const productId = getStr(ctx, 'productId', i);
		return whazingApiRequest.call(ctx, 'GET', `/catalog/products/${productId}`);
	}

	if (operation === 'updateProduct') {
		const productId = getStr(ctx, 'productId', i);
		const fields = ctx.getNodeParameter('productFields', i, {}) as IDataObject;
		const body: IDataObject = {};
		for (const key of [
			'name',
			'description',
			'sku',
			'price',
			'salePrice',
			'currency',
			'link',
			'category',
			'brand',
			'availability',
			'imageUrl',
		]) {
			if (fields[key] !== undefined && fields[key] !== '') body[key] = fields[key];
		}
		if (fields.stock !== undefined) body.stock = Number(fields.stock);
		if (fields.isHidden !== undefined) body.isHidden = Boolean(fields.isHidden);
		if (typeof fields.extraImages === 'string' && fields.extraImages.trim()) {
			body.extraImages = fields.extraImages
				.split(',')
				.map((s) => s.trim())
				.filter(Boolean);
		}
		if (fields.collectionIds !== undefined) {
			body.collectionIds = parseIdList(fields.collectionIds);
		}
		return whazingApiRequest.call(ctx, 'PUT', `/catalog/products/${productId}`, body);
	}

	if (operation === 'deleteProduct') {
		const productId = getStr(ctx, 'productId', i);
		return whazingApiRequest.call(ctx, 'DELETE', `/catalog/products/${productId}`);
	}

	if (operation === 'listLinks') {
		return whazingApiRequest.call(ctx, 'GET', '/catalog/links');
	}

	if (operation === 'createLink') {
		const collectionId = getStr(ctx, 'linkCollectionId', i);
		const body: IDataObject = {};
		if (collectionId) body.collectionId = Number(collectionId);
		return whazingApiRequest.call(ctx, 'POST', '/catalog/links', body);
	}

	if (operation === 'getLink') {
		const linkId = getStr(ctx, 'linkId', i);
		return whazingApiRequest.call(ctx, 'GET', `/catalog/links/${linkId}`);
	}

	if (operation === 'updateLink') {
		const linkId = getStr(ctx, 'linkId', i);
		const enabled = ctx.getNodeParameter('linkEnabled', i, true) as boolean;
		const collectionId = getStr(ctx, 'linkCollectionId', i);
		const body: IDataObject = {
			enabled,
			collectionId: collectionId ? Number(collectionId) : null,
		};
		return whazingApiRequest.call(ctx, 'PUT', `/catalog/links/${linkId}`, body);
	}

	if (operation === 'deleteLink') {
		const linkId = getStr(ctx, 'linkId', i);
		return whazingApiRequest.call(ctx, 'DELETE', `/catalog/links/${linkId}`);
	}

	if (operation === 'listCollections') {
		return whazingApiRequest.call(ctx, 'GET', '/catalog/collections');
	}

	if (operation === 'createCollection') {
		const name = getStr(ctx, 'collectionName', i);
		const productIds = parseIdList(ctx.getNodeParameter('collectionProductIds', i, ''));
		const body: IDataObject = { name };
		if (productIds.length > 0) body.productIds = productIds;
		return whazingApiRequest.call(ctx, 'POST', '/catalog/collections', body);
	}

	if (operation === 'getCollection') {
		const collectionId = getStr(ctx, 'collectionId', i);
		return whazingApiRequest.call(ctx, 'GET', `/catalog/collections/${collectionId}`);
	}

	if (operation === 'updateCollection') {
		const collectionId = getStr(ctx, 'collectionId', i);
		const name = getStr(ctx, 'collectionName', i);
		const rawProductIds = getStr(ctx, 'collectionProductIds', i);
		const body: IDataObject = { name };
		if (rawProductIds) {
			body.productIds = parseIdList(rawProductIds);
		}
		return whazingApiRequest.call(ctx, 'PUT', `/catalog/collections/${collectionId}`, body);
	}

	if (operation === 'deleteCollection') {
		const collectionId = getStr(ctx, 'collectionId', i);
		return whazingApiRequest.call(ctx, 'DELETE', `/catalog/collections/${collectionId}`);
	}

	if (operation === 'addCollectionProducts') {
		const collectionId = getStr(ctx, 'collectionId', i);
		const productIds = parseIdList(ctx.getNodeParameter('collectionProductIds', i, ''));
		if (productIds.length === 0) {
			throw new NodeOperationError(ctx.getNode(), 'Informe ao menos um ID de produto para associar à coleção.', {
				itemIndex: i,
			});
		}
		return whazingApiRequest.call(ctx, 'POST', `/catalog/collections/${collectionId}/products`, {
			productIds,
		});
	}

	if (operation === 'removeCollectionProduct') {
		const collectionId = getStr(ctx, 'collectionId', i);
		const productId = getStr(ctx, 'productId', i);
		return whazingApiRequest.call(
			ctx,
			'DELETE',
			`/catalog/collections/${collectionId}/products/${productId}`,
		);
	}

	throw new NodeOperationError(
		ctx.getNode(),
		`Operação "${operation}" não reconhecida para o recurso "catalog".`,
		{ itemIndex: i },
	);
}
