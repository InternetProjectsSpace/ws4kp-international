// City lists for Travel Forecast and Regional Forecast.
// A custom list is a JSON file of { name, latitude, longitude, label? }.
// With no custom file, Travel uses the built-in US TravelCities list and
// Regional keeps the built-in US map (regional === null).

const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,40}$/;

const normalizeCity = (raw) => {
	if (!raw || typeof raw !== 'object') return null;
	const name = raw.name ?? raw.Name ?? raw.city;
	const latitude = Number(raw.latitude ?? raw.Latitude ?? raw.lat);
	const longitude = Number(raw.longitude ?? raw.Longitude ?? raw.lon);
	if (!name || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
	const city = { name: String(name), latitude, longitude };
	if (raw.label) city.label = String(raw.label);
	return city;
};

const displayName = (city) => String(city?.label || city?.name || city?.city || city?.Name || '');

const defaultTravel = () => {
	const source = (typeof TravelCities !== 'undefined') ? TravelCities : [];
	return source.map((city) => normalizeCity(city)).filter(Boolean);
};

const finalize = (raw, source) => {
	const body = Array.isArray(raw) ? { cities: raw } : (raw || {});
	const shared = Array.isArray(body.cities) ? body.cities : null;
	const travelSource = Array.isArray(body.travel) ? body.travel : shared;
	const regionalSource = Array.isArray(body.regional) ? body.regional : shared;
	const travel = travelSource
		? travelSource.map((city) => normalizeCity(city)).filter(Boolean)
		: defaultTravel();
	const regional = regionalSource
		? regionalSource.map((city) => normalizeCity(city)).filter(Boolean)
		: null;
	return {
		source,
		travel: travel.length ? travel : defaultTravel(),
		regional: regional && regional.length ? regional : null,
	};
};

const loadNamed = async (requested) => {
	let url = null;
	if (NAME_RE.test(requested)) url = `/configs/cities/${requested}.json`;
	else if (/^\/configs\/cities\/[A-Za-z0-9][A-Za-z0-9_-]{0,40}\.json$/.test(requested)) url = requested;
	if (!url) return null;
	const res = await fetch(url, { cache: 'no-store' });
	if (!res.ok) return null;
	return finalize(await res.json(), 'example');
};

let pending;

const loadCityLists = () => {
	if (!pending) pending = loadCityListsNow();
	return pending;
};

const loadCityListsNow = async () => {
	try {
		const requested = new URLSearchParams(window.location.search).get('cities');
		if (requested) {
			const fromQuery = await loadNamed(requested);
			if (fromQuery) return fromQuery;
			console.warn(`City list "${requested}" was not found; using the built-in US lists`);
		}
	} catch (error) {
		console.warn('Unable to read the cities query parameter', error);
	}

	try {
		const res = await fetch('/api/cities', { cache: 'no-store' });
		if (res.ok) {
			const body = await res.json();
			if (body && body.source && body.source !== 'default') return finalize(body, body.source);
		}
	} catch (error) {
		console.warn('City config API unavailable; using the built-in US lists', error);
	}

	return { source: 'default', travel: defaultTravel(), regional: null };
};

export {
	normalizeCity,
	displayName,
	loadCityLists,
	defaultTravel,
};
