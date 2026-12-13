// Spanish (Rioplatense) helpers. Other languages live in server/scripts/modules/i18n/.
// Day indexes match luxDay(): 0 = Sunday … 6 = Saturday.
const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const DAY3 = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MON3 = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

// luxon DateTime weekday is 1 = Monday … 7 = Sunday
const luxDay = (dt) => dt.weekday % 7;

const CONDITIONS = {
	'Clear sky': 'Despejado',
	'Mainly clear': 'Poco Nublado',
	'Partly cloudy': 'Parc. Nublado',
	Overcast: 'Cubierto',
	Fog: 'Niebla',
	'Depositing rime fog': 'Niebla Helada',
	'Light Drizzle': 'Llovizna Débil',
	'Moderate Drizzle': 'Llovizna',
	'Dense Drizzle': 'Llovizna Fuerte',
	'Light Freezing Drizzle': 'Llovizna Helada',
	'Dense Freezing Drizzle': 'Llovizna Helada',
	'Slight Rain': 'Lluvia Débil',
	'Moderate Rain': 'Lluvia',
	'Heavy Rain': 'Lluvia Fuerte',
	'Light Freezing Rain': 'Lluvia Helada',
	'Heavy Freezing Rain': 'Lluvia Helada',
	'Slight Snow fall': 'Nieve Débil',
	'Moderate Snow fall': 'Nieve',
	'Heavy Snow fall': 'Nieve Fuerte',
	'Snow grains': 'Nieve Granular',
	'Slight Rain showers': 'Chaparrones',
	'Moderate Rain showers': 'Chaparrones',
	'Violent Rain showers': 'Aguaceros',
	'Slight Snow showers': 'Nevadas Débiles',
	'Heavy Snow Showers': 'Nevadas Fuertes',
	Thunderstorm: 'Tormenta',
	'Thunderstorm with slight hail': 'Granizo',
	'Thunderstorm with heavy hail': 'Granizo',
	Thunder: 'Tormenta',
	"T'storm": 'Tormenta',
};

const esCondition = (text) => {
	if (!text) return text;
	if (CONDITIONS[text]) return CONDITIONS[text];
	const key = Object.keys(CONDITIONS).find((k) => k.toLowerCase() === String(text).toLowerCase());
	return key ? CONDITIONS[key] : text;
};

const MOON = {
	New: 'Nueva', First: 'Creciente', Full: 'Llena', Last: 'Menguante',
};

// Screen names passed to WeatherDisplay stay in English. This map is the Spanish label.
const esDisplayName = {
	'Current Conditions': 'Condiciones Actuales',
	'Local Forecast': 'Pronóstico Local',
	'Extended Forecast': 'Pronóstico Extendido',
	'Latest Observations': 'Últimas Observaciones',
	'Regional Forecast': 'Pronóstico Regional',
	'Travel Forecast': 'Pronóstico de Viaje',
	Almanac: 'Almanaque',
	'Hourly Forecast': 'Pronóstico por Hora',
	'Hourly Graph': 'Gráfico por Hora',
	'Local Radar': 'Radar Local',
	'Regional Satellite': 'Satélite Regional',
	'Air Quality': 'Calidad del Aire',
	'Marine Forecast': 'Pronóstico Marítimo',
	Hazards: 'Alertas',
	'Personal Weather Station': 'Estación Personal',
};

// Spanish compass, same 16-point order as directionToNSEW.
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];

export {
	DAYS, DAY3, MON3, luxDay, esCondition, MOON, esDisplayName, COMPASS,
};
