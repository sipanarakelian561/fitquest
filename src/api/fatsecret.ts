import { FATSECRET_API_URL, FATSECRET_CLIENT_ID, FATSECRET_CLIENT_SECRET, FATSECRET_TOKEN_URL, FATSECRET_PROXY_BASE_URL, getCachedToken, setCachedToken } from '../config/fatsecret';

type FatSecretSearchFood = {
	food_id: string;
	food_name: string;
	food_type?: string;
	brand_name?: string;
	food_description?: string;
};

type FatSecretServing = {
	serving_id?: string;
	serving_description?: string;
	calories?: string;
	protein?: string;
	carbohydrate?: string;
	fat?: string;
	serving_weight_grams?: string;
	metric_serving_amount?: string;
	metric_serving_unit?: string;
};

type FatSecretFoodDetails = {
	food: {
		food_id: string;
		food_name: string;
		brand_name?: string;
		food_type?: string;
		servings?: {
			serving: FatSecretServing | FatSecretServing[];
		};
	};
};

function toBase64(input: string): string {
	// Prefer native btoa if available (Hermes may provide it)
	// Note: Assumes input is ASCII
	// eslint-disable-next-line @typescript-eslint/ban-ts-comment
	// @ts-ignore
	if (typeof globalThis.btoa === 'function') return globalThis.btoa(input);
	const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
	let str = input;
	let output = '';
	for (let block = 0, charCode, i = 0, map = chars; str.charAt(i | 0) || ((map = '='), i % 1); output += map.charAt(63 & (block >> (8 - (i % 1) * 8)))) {
		charCode = str.charCodeAt((i += 3 / 4));
		if (charCode > 0xff) {
			throw new Error('toBase64 only supports ASCII strings');
		}
		block = (block << 8) | charCode;
	}
	return output;
}

async function getAccessToken(): Promise<string> {
	const cached = getCachedToken();
	if (cached) return cached;

	const basicAuth = toBase64(`${FATSECRET_CLIENT_ID}:${FATSECRET_CLIENT_SECRET}`);
	const res = await fetch(FATSECRET_TOKEN_URL, {
		method: 'POST',
		headers: {
			Authorization: `Basic ${basicAuth}`,
			Accept: 'application/json',
			'Content-Type': 'application/x-www-form-urlencoded',
		},
		body: new URLSearchParams({
			grant_type: 'client_credentials',
			scope: 'premier',
		}).toString(),
	});

	if (!res.ok) {
		const text = await res.text();
		throw new Error(`FatSecret token error: ${res.status} ${text}`);
	}

	const json = await res.json();
	if (!json.access_token) throw new Error('FatSecret token missing access_token');
	setCachedToken(json.access_token, json.expires_in ?? 3600);
	return json.access_token as string;
}

export async function searchFoods(searchExpression: string, pageNumber = 1, maxResults = 20): Promise<FatSecretSearchFood[]> {
	// If a proxy is configured, use it to bypass IP allowlist
	if (FATSECRET_PROXY_BASE_URL) {
		const url = `${FATSECRET_PROXY_BASE_URL.replace(/\/$/, '')}/fatsecret/search?query=${encodeURIComponent(searchExpression)}&page=${pageNumber}&max=${maxResults}`;
		const res = await fetch(url, { headers: { Accept: 'application/json' } });
		if (!res.ok) {
			const text = await res.text();
			throw new Error(`Proxy search error: ${res.status} ${text}`);
		}
		const json = await res.json();
		return (json?.foods ?? []) as FatSecretSearchFood[];
	}

	const token = await getAccessToken();
	const body = new URLSearchParams({
		method: 'foods.search',
		format: 'json',
		search_expression: searchExpression,
		page_number: String(pageNumber),
		max_results: String(maxResults),
	});

	const res = await fetch(FATSECRET_API_URL, {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${token}`,
			Accept: 'application/json',
			'Content-Type': 'application/x-www-form-urlencoded',
		},
		body: body.toString(),
	});

	if (!res.ok) {
		const text = await res.text();
		throw new Error(`FatSecret search error: ${res.status} ${text}`);
	}

	const json = await res.json();
	if (json?.error) {
		throw new Error(`FatSecret: ${json.error?.code || ''} ${json.error?.message || 'Unknown error'}`.trim());
	}
	const foods = json?.foods;
	// If API returns explicit zero results
	if (foods && typeof foods.total_results !== 'undefined' && Number(foods.total_results) === 0) {
		return [];
	}
	const items = foods?.food
		? Array.isArray(foods.food)
			? foods.food
			: [foods.food]
		: [];
	return items as FatSecretSearchFood[];
}

export async function getFoodDetails(foodId: string): Promise<FatSecretFoodDetails> {
	// If a proxy is configured, use it
	if (FATSECRET_PROXY_BASE_URL) {
		const url = `${FATSECRET_PROXY_BASE_URL.replace(/\/$/, '')}/fatsecret/details?food_id=${encodeURIComponent(foodId)}`;
		const res = await fetch(url, { headers: { Accept: 'application/json' } });
		if (!res.ok) {
			const text = await res.text();
			throw new Error(`Proxy details error: ${res.status} ${text}`);
		}
		return (await res.json()) as FatSecretFoodDetails;
	}

	const token = await getAccessToken();
	const body = new URLSearchParams({
		method: 'food.get.v2',
		format: 'json',
		food_id: foodId,
	});

	const res = await fetch(FATSECRET_API_URL, {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${token}`,
			'Content-Type': 'application/x-www-form-urlencoded',
		},
		body: body.toString(),
	});

	if (!res.ok) {
		const text = await res.text();
		throw new Error(`FatSecret details error: ${res.status} ${text}`);
	}
	return (await res.json()) as FatSecretFoodDetails;
}

export type AppFood = {
	id: string;
	name: string;
	category: string;
	serving: string;
	unitGrams?: { oz?: number; cup?: number };
	calories: number; // per 100g
	protein: number; // per 100g (g)
	carbs: number; // per 100g (g)
	fat: number; // per 100g (g)
};

function toNumber(value?: string): number {
	if (!value) return 0;
	const n = Number(value);
	return Number.isFinite(n) ? n : 0;
}

function pickBestServing(servings: FatSecretServing | FatSecretServing[] | undefined): FatSecretServing | null {
	if (!servings) return null;
	const list = Array.isArray(servings) ? servings : [servings];
	// Prefer a serving with explicit gram weight
	const withGrams = list.find((s) => toNumber(s.serving_weight_grams) > 0);
	if (withGrams) return withGrams;
	// Next prefer metric unit grams
	const metricGrams = list.find((s) => (s.metric_serving_unit || '').toLowerCase() === 'g' && toNumber(s.metric_serving_amount) > 0);
	if (metricGrams) return metricGrams;
	// Fallback to first
	return list[0] ?? null;
}



function extractUnitGrams(servings: FatSecretServing | FatSecretServing[] | undefined): { oz?: number; cup?: number } | undefined {
	if (!servings) return undefined;
	const list = Array.isArray(servings) ? servings : [servings];
	let oz: number | undefined;
	let cup: number | undefined;
	for (const s of list) {
		const desc = (s.serving_description || '').toLowerCase();
		let grams = toNumber(s.serving_weight_grams);
		if (!grams && (s.metric_serving_unit || '').toLowerCase() === 'g') {
			grams = toNumber(s.metric_serving_amount);
		}
		if (grams > 0) {
			if (!oz && (desc.includes('oz') || desc.includes('ounce'))) {
				oz = grams;
			}
			if (!cup && desc.includes('cup')) {
				cup = grams;
			}
		}
	}
	if (!oz) oz = 28.3495;
	const result: { oz?: number; cup?: number } = {};
	if (oz) result.oz = oz;
	if (cup && cup > 0) result.cup = cup;
	return result;
}

export function mapDetailsToPer100g(details: FatSecretFoodDetails): AppFood | null {
	const f = details.food;
	const serving = pickBestServing(f.servings?.serving);
	if (!serving) return null;

	let grams = toNumber(serving.serving_weight_grams);
	if (!grams && (serving.metric_serving_unit || '').toLowerCase() === 'g') {
		grams = toNumber(serving.metric_serving_amount);
	}
	if (!grams || grams <= 0) {
		return null;
	}

	const cal = toNumber(serving.calories);
	const pro = toNumber(serving.protein);
	const carb = toNumber(serving.carbohydrate);
	const fat = toNumber(serving.fat);

	const factor = 100 / grams;
	const unitGrams = extractUnitGrams(f.servings?.serving);

	return {
		id: f.food_id,
		name: f.food_name,
		category: f.brand_name || f.food_type || 'food',
		serving: serving.serving_description || `${grams} g`,
		unitGrams,
		calories: Math.round(cal * factor),
		protein: Math.round(pro * factor * 10) / 10,
		carbs: Math.round(carb * factor * 10) / 10,
		fat: Math.round(fat * factor * 10) / 10,
	};
}


