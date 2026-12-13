// One Open-Meteo forecast request for many cities. Locations are comma-separated
// and the API returns an array in the same order. Large lists are split so the URL stays short.
import { json } from './fetch.mjs';
import { normalizeCity } from './cities.mjs';

const ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
const CHUNK = 40;

const chunk = (list, size) => {
	const parts = [];
	for (let i = 0; i < list.length; i += size) parts.push(list.slice(i, i + size));
	return parts;
};

const fetchChunk = async (cities, fields) => {
	const params = new URLSearchParams({
		latitude: cities.map((city) => city.latitude).join(','),
		longitude: cities.map((city) => city.longitude).join(','),
		timezone: 'auto',
		temperature_unit: 'celsius',
		wind_speed_unit: 'kmh',
	});
	if (fields.current) params.set('current', fields.current);
	if (fields.daily) params.set('daily', fields.daily);
	if (fields.hourly) params.set('hourly', fields.hourly);
	if (fields.forecastDays) params.set('forecast_days', String(fields.forecastDays));
	if (fields.forecastHours) params.set('forecast_hours', String(fields.forecastHours));
	const data = await json(`${ENDPOINT}?${params.toString()}`);
	if (Array.isArray(data)) return data;
	if (data && data.error) throw new Error(data.reason || 'Open-Meteo error');
	return [data];
};

// Returns an array aligned with `places`. A failed chunk yields nulls for those cities.
const fetchForecastBatch = async (places, fields) => {
	const cities = places.map((place) => normalizeCity(place));
	const indexed = cities.map((city, index) => ({ city, index })).filter((row) => row.city);
	const results = places.map(() => null);
	const groups = chunk(indexed, CHUNK);
	await Promise.all(groups.map(async (group) => {
		try {
			const forecasts = await fetchChunk(group.map((row) => row.city), fields);
			group.forEach((row, i) => {
				results[row.index] = forecasts[i] || null;
			});
		} catch (error) {
			console.warn(`Open-Meteo batch failed for ${group.length} cities`, error);
		}
	}));
	return results;
};

export default fetchForecastBatch;
