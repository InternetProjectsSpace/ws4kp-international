// Timeouts, retries, and a last-good cache so an unattended display keeps showing data
// when a request stalls or the network blips. Callers keep the same json/text/blob API.
import { rewriteUrl } from './cors.mjs';

const json = (url, params) => fetchAsync(url, 'json', params);
const text = (url, params) => fetchAsync(url, 'text', params);
const blob = (url, params) => fetchAsync(url, 'blob', params);

const DEFAULT_TIMEOUT = 20_000;
const MIN_RETRIES = 2;
const CACHE_PREFIX = 'wsrel1:';
const CACHE_MAX_AGE = 6 * 60 * 60 * 1000;
const CACHE_MAX_AGE_ALERTS = 20 * 60 * 1000;
const CACHE_MAX_CHARS = 700_000;

const cacheGet = (key) => {
	try {
		const raw = localStorage.getItem(key);
		if (!raw) return undefined;
		const entry = JSON.parse(raw);
		const maxAge = /alerts\/active/.test(key) ? CACHE_MAX_AGE_ALERTS : CACHE_MAX_AGE;
		return (Date.now() - entry.t) < maxAge ? entry.v : undefined;
	} catch {
		return undefined;
	}
};

const cachePut = (key, value) => {
	try {
		if (value === null || typeof value !== 'object') return;
		const raw = JSON.stringify({ t: Date.now(), v: value });
		if (raw.length > CACHE_MAX_CHARS) return;
		try {
			localStorage.setItem(key, raw);
		} catch {
			// quota: drop our own entries and try once more
			Object.keys(localStorage).filter((k) => k.startsWith(CACHE_PREFIX)).forEach((k) => localStorage.removeItem(k));
			try { localStorage.setItem(key, raw); } catch { /* give up quietly */ }
		}
	} catch { /* never let caching break a fetch */ }
};

const timeoutSignal = (ms) => {
	if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
		return AbortSignal.timeout(ms);
	}
	const controller = new AbortController();
	setTimeout(() => controller.abort(), ms);
	return controller.signal;
};

const fetchAsync = async (_url, responseType, _params = {}) => {
	// combine default and provided parameters
	const params = {
		method: 'GET',
		mode: 'cors',
		type: 'GET',
		retryCount: 0,
		..._params,
	};

	// build a url, including the rewrite for cors if necessary
	let corsUrl = _url;
	if (params.cors === true) corsUrl = rewriteUrl(_url);
	const url = new URL(corsUrl, `${window.location.origin}/`);
	// match the security protocol when not on localhost
	// url.protocol = window.location.hostname === 'localhost' ? url.protocol : window.location.protocol;
	// add parameters if necessary
	if (params.data) {
		Object.keys(params.data).forEach((key) => {
			// get the value
			const value = params.data[key];
			// add to the url
			url.searchParams.append(key, value);
		});
	}

	// retries: always at least MIN_RETRIES, except the marine API which is queried with several models
	// on purpose and returns odd status codes for the unsupported ones
	const isMarine = url.hostname.startsWith('marine-api');
	params.retryCount = isMarine ? params.retryCount : Math.max(params.retryCount, MIN_RETRIES);
	if (params.timeout === undefined) params.timeout = DEFAULT_TIMEOUT;
	// store original number of retries
	params.originalRetries = params.retryCount;

	const cacheable = responseType === 'json' && params.method === 'GET';
	const cacheKey = `${CACHE_PREFIX}${url.toString()}`;

	// when a last-good copy exists, don't spend the full retry budget before falling back to it
	if (cacheable && cacheGet(cacheKey) !== undefined) {
		params.retryCount = Math.min(params.retryCount, 1);
		params.originalRetries = params.retryCount;
	}

	try {
		// make the request
		const response = await doFetch(url, params);

		// check for ok response
		if (!response.ok) throw new Error(`Fetch error ${response.status} ${response.statusText} while fetching ${response.url}`);
		// return the requested response
		switch (responseType) {
			case 'json': {
				const data = await response.json();
				if (cacheable) cachePut(cacheKey, data);
				return data;
			}
			case 'text':
				return response.text();
			case 'blob':
				return response.blob();
			default:
				return response;
		}
	} catch (error) {
		if (cacheable) {
			const stale = cacheGet(cacheKey);
			if (stale !== undefined) {
				console.warn(`fetch failed (${error.message}), serving last good data for ${url}`);
				return stale;
			}
		}
		throw error;
	}
};

const isRetryableStatus = (status) => (status >= 500 && status <= 599) || status === 429 || status === 408;

// fetch with retry and back-off
const doFetch = async (url, params) => {
	let attempt = 0;
	// eslint-disable-next-line no-constant-condition
	while (true) {
		const retriesLeft = params.retryCount - attempt;
		let reason;
		try {
			// eslint-disable-next-line no-await-in-loop
			const response = await fetch(url, { ...params, signal: timeoutSignal(params.timeout) });
			if (!isRetryableStatus(response.status) || retriesLeft <= 0) return response;
			reason = `HTTP ${response.status}`;
		} catch (error) {
			if (retriesLeft <= 0) throw error;
			reason = error.name === 'TimeoutError' || error.name === 'AbortError'
				? `timeout after ${Math.round(params.timeout / 1000)}s`
				: `network error: ${error.message}`;
		}
		attempt += 1;
		// call the "still waiting" function once
		if (attempt === 1 && typeof params.stillWaiting === 'function') {
			try { params.stillWaiting(); } catch { /* ignore */ }
		}
		const wait = retryDelay(attempt);
		console.warn(`retry ${attempt}/${params.retryCount} for ${url} - ${reason} (in ${wait} ms)`);
		// eslint-disable-next-line no-await-in-loop
		await new Promise((resolve) => { setTimeout(resolve, wait); });
	}
};

const retryDelay = (retryNumber) => {
	switch (retryNumber) {
		case 1: return 2000;
		case 2: return 4000;
		case 3: return 8000;
		case 4: return 15_000;
		default: return 30_000;
	}
};

export {
	json,
	text,
	blob,
};
