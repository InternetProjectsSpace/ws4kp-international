import { directionToNSEW } from './calc.mjs';
import ConversionHelpers from './conversionHelpers.mjs';
import { getLanguage } from '../i18n/index.mjs';
import { DAYS } from './es.mjs';

const PHRASES = {
	en: {
		precip: ['PRECIPITATION PROBABILITY', 'EXPECTED PRECIPITATION LIKELIHOOD', 'CHANCE OF SHOWERS', 'PRECIPITATION POSSIBLE', 'LIKELIHOOD OF RAIN', 'SHOWERS EXPECTED', 'PRECIPITATION LIKELY'],
		cloudy: ['CLOUD COVER', 'SKIES WILL BE MOSTLY CLOUDY', 'OVERCAST CONDITIONS EXPECTED', 'PARTLY CLOUDY SKIES', 'MOSTLY CLOUDY WITH INTERVALS OF SUN', 'CLOUDS DOMINATING THE SKY'],
		clear: ['MOSTLY CLEAR SKIES', 'FEW CLOUDS EXPECTED', 'SKIES REMAINING CLEAR', 'CLEAR AND SUNNY', 'BRIGHT SKIES EXPECTED', 'VERY LITTLE CLOUD COVER'],
		templates: [
			'{period}...  {cloudCover}, WITH A {tempLabel} AROUND {temp}. {windInfo}. {precipChance}',
			'{period}... {cloudCover}, {tempLabel} NEAR {temp}. {windInfo}. {precipChance}',
			'{period}... {cloudCover}, {tempLabel} CLOSE TO {temp}. {windInfo}. {precipChance}',
			'{cloudCover} THIS {period}, WITH {tempLabel} AROUND {temp}. {windInfo}. {precipChance}',
			'{period} FORECAST: {cloudCover}, {tempLabel} {temp}. {windInfo}. {precipChance}',
			'{period} OUTLOOK: {cloudCover}, EXPECT A {tempLabel} AROUND {temp}. {windInfo}. {precipChance}',
			'{period} WEATHER: {cloudCover}, {tempLabel} AT {temp}. {windInfo}. {precipChance}',
			'{period}... {cloudCover}. {windInfo}. {precipChance} {tempLabel} AROUND {temp}.',
			'{period} FORECAST: {cloudCover}, WITH TEMPERATURES AROUND {temp}. {windInfo}. {precipChance}',
			'{period} WEATHER OUTLOOK: {cloudCover}. {windInfo}. {precipChance} EXPECT TEMPERATURES AROUND {temp}.',
		],
		period: { MORNING: 'MORNING', NIGHT: 'NIGHT' },
		high: 'HIGH',
		low: 'LOW',
		none: 'PRECIPITATION NOT EXPECTED.',
		wind: (dir, min, max, unit) => `${dir} WIND ${min} TO ${max} ${unit}`,
		precipLine: (phrase, when, chance) => `${phrase} ${when}. CHANCE IS ${chance}%.`,
		after: (hour) => `AFTER ${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`,
	},
	es: {
		precip: ['PROBABILIDAD DE LLUVIAS', 'POSIBLES CHAPARRONES', 'LLUVIAS PROBABLES', 'POSIBLES PRECIPITACIONES', 'CHANCE DE LLUVIAS', 'SE ESPERAN LLUVIAS', 'PRECIPITACIONES PROBABLES'],
		cloudy: ['CIELO NUBLADO', 'CIELO MAYORMENTE NUBLADO', 'CIELO CUBIERTO'],
		clear: ['CIELO MAYORMENTE DESPEJADO', 'POCAS NUBES', 'CIELO DESPEJADO'],
		templates: [
			'{period}... {cloudCover}, CON UNA {tempLabel} CERCANA A {temp}. {windInfo}. {precipChance}',
			'{period}... {cloudCover}, {tempLabel} DE {temp}. {windInfo}. {precipChance}',
			'{period}... {cloudCover}, {tempLabel} ALREDEDOR DE {temp}. {windInfo}. {precipChance}',
			'{period}... {cloudCover}. {tempLabel} PREVISTA DE {temp}. {windInfo}. {precipChance}',
			'{period}... {cloudCover}. {windInfo}. {precipChance} {tempLabel} CERCANA A {temp}.',
			'{period}... {cloudCover}, CON TEMPERATURAS CERCANAS A {temp}. {windInfo}. {precipChance}',
		],
		period: { MORNING: 'DURANTE EL DÍA', NIGHT: 'POR LA NOCHE' },
		high: 'MÁXIMA',
		low: 'MÍNIMA',
		none: 'SIN PRECIPITACIONES PREVISTAS.',
		wind: (dir, min, max, unit) => `VIENTO DEL ${dir} DE ${min} A ${max} ${unit}`,
		precipLine: (phrase, when, chance) => `${phrase} ${when}. PROBABILIDAD ${chance}%.`,
		after: (hour) => `DESPUÉS DE LAS ${hour} HS`,
	},
};

const pick = (list) => list[Math.floor(Math.random() * list.length)];

// 'YYYY-MM-DD' parsed with new Date() is UTC midnight, which is the previous evening
// in the Americas and used to leave every local-forecast period empty.
const calendarDate = (dateStamp) => {
	if (typeof dateStamp === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dateStamp)) return dateStamp.slice(0, 10);
	const parsed = new Date(dateStamp);
	const month = String(parsed.getMonth() + 1).padStart(2, '0');
	const day = String(parsed.getDate()).padStart(2, '0');
	return `${parsed.getFullYear()}-${month}-${day}`;
};

const entryDate = (time) => {
	const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(time));
	return match ? match[1] : '';
};

const entryHour = (time) => {
	const match = /T(\d{2})/.exec(String(time));
	if (match) return parseInt(match[1], 10);
	return new Date(time).getHours();
};

function generateLocalForecast(dateStamp, hourlyData) {
	const MORNING_HOURS = [...Array(12).keys()].map((h) => h + 6); // 6 AM - 6 PM
	const NIGHT_HOURS = [...Array(6).keys()].map((h) => h + 18).concat([...Array(6).keys()]); // 6 PM - 6 AM
	const phrases = PHRASES[getLanguage()] || PHRASES.en;

	function getMostFrequent(arr) {
		return arr.sort((a, b) => arr.filter((v) => v === a).length - arr.filter((v) => v === b).length).pop();
	}

	function processForecast(periodHours, period) {
		const hours = period === 'MORNING' ? MORNING_HOURS : NIGHT_HOURS;
		const periodData = periodHours.filter((entry) => hours.includes(entryHour(entry.time)));
		if (!periodData.length) return null;

		const temps = periodData.map((entry) => ConversionHelpers.convertTemperatureUnits(Math.round(entry.temperature_2m)));
		const temp = period === 'MORNING' ? Math.max(...temps) : Math.min(...temps);
		const tempLabel = period === 'MORNING' ? phrases.high : phrases.low;

		const windSpeeds = periodData.map((entry) => ConversionHelpers.convertWindUnits(Math.round(entry.wind_speed_10m)));
		const windDirs = periodData.map((entry) => entry.wind_direction_10m);
		const windInfo = phrases.wind(
			directionToNSEW(getMostFrequent(windDirs)),
			Math.min(...windSpeeds),
			Math.max(...windSpeeds),
			ConversionHelpers.getWindUnitText().toUpperCase(),
		);

		const precipProbs = periodData.map((entry) => entry.precipitation_probability);
		const maxPrecip = Math.max(...precipProbs);
		let precipChance = phrases.none;

		if (maxPrecip >= 30) {
			const peakHour = periodData.find((entry) => entry.precipitation_probability === maxPrecip)?.time;
			precipChance = phrases.precipLine(pick(phrases.precip), phrases.after(entryHour(peakHour)), maxPrecip);
		}

		const cloudCover = periodData.map((entry) => entry.cloud_cover);
		const averagedCloudCover = Math.max(...cloudCover);
		const cloudCoverText = averagedCloudCover < 50 ? pick(phrases.clear) : pick(phrases.cloudy);

		const forecastText = pick(phrases.templates)
			.replace('{period}', phrases.period[period])
			.replace('{cloudCover}', cloudCoverText)
			.replace('{tempLabel}', tempLabel)
			.replace('{temp}', temp)
			.replace('{windInfo}', windInfo)
			.replace('{precipChance}', precipChance)
			.replace(/\n/g, '')
			.replace(/\r/g, '');

		return {
			period,
			temperature: { label: tempLabel, value: temp },
			wind: windInfo,
			precipitation: precipChance,
			skyCondition: cloudCover,
			text: forecastText,
		};
	}

	const dateKey = calendarDate(dateStamp);
	const [year, month, day] = dateKey.split('-').map((part) => parseInt(part, 10));
	const dayDate = new Date(year, month - 1, day);
	const dayStr = getLanguage() === 'es'
		? DAYS[dayDate.getDay()].toUpperCase()
		: dayDate.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase();

	const dailyData = (hourlyData || []).filter((entry) => entryDate(entry.time) === dateKey);

	return JSON.stringify({
		date: dayStr,
		periods: {
			morning: processForecast(dailyData, 'MORNING'),
			night: processForecast(dailyData, 'NIGHT'),
		},
	}, null, 2);
}

export {
	// eslint-disable-next-line import/prefer-default-export
	generateLocalForecast,
};
