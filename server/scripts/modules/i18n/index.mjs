// Language packs. English is the source string and the default.
// To add a language: create ./xx.mjs (a map of English source -> translation),
// import it here, and add it to `catalogs` and the Language setting in settings.mjs.
import esUi from './es.mjs';
import {
	DAYS, DAY3, MON3, luxDay, esCondition, MOON, esDisplayName,
} from '../utils/es.mjs';

const catalogs = {
	es: esUi,
};

// A few titles share an English word ("Forecast") that translates differently per screen.
const EN_KEYS = {
	'title.local.top': 'Local',
	'title.local.bottom': 'Forecast',
	'title.extended.top': 'Extended',
	'title.extended.bottom': 'Forecast',
	'title.hourly.top': 'Hourly',
	'title.hourly.bottom': 'Forecast',
	'travel.low': 'LOW',
	'travel.high': 'HIGH',
	'title.sat.top': 'Regional',
	'title.sat.bottom': 'Satellite',
	'title.radar.top': 'Local',
	'title.radar.bottom': 'Radar',
};

const SUPPORTED = ['en', 'es'];

const readLanguage = () => {
	try {
		const params = new URLSearchParams(window.location.search);
		const fromUrl = params.get('settings-language-select');
		if (fromUrl && (SUPPORTED.includes(fromUrl) || catalogs[fromUrl])) return fromUrl;
		const stored = JSON.parse(localStorage.getItem('Settings') || '{}');
		if (stored.language && (SUPPORTED.includes(stored.language) || catalogs[stored.language])) {
			return stored.language;
		}
	} catch {
		/* keep English */
	}
	return 'en';
};

let language = (typeof window !== 'undefined') ? readLanguage() : 'en';

const getLanguage = () => language;

const setLanguage = (code) => {
	language = (catalogs[code] || code === 'en') ? code : 'en';
	if (typeof document !== 'undefined') applyDocument();
};

const registerLanguage = (code, catalog) => {
	catalogs[code] = catalog;
	if (!SUPPORTED.includes(code)) SUPPORTED.push(code);
};

const t = (key) => {
	if (key == null || key === '') return key;
	const text = String(key);
	if (language === 'en') return EN_KEYS[text] || text;
	const pack = catalogs[language];
	if (pack && Object.prototype.hasOwnProperty.call(pack, text)) return pack[text];
	if (language === 'es') {
		if (esDisplayName[text]) return esDisplayName[text];
		if (MOON[text]) return MOON[text];
		const condition = esCondition(text);
		if (condition !== text) return condition;
	}
	return text;
};

const localizeCondition = (text) => t(text);

const weekdayLong = (dt) => {
	if (language === 'es') return DAYS[luxDay(dt)];
	return dt.setLocale('en-US').toLocaleString({ weekday: 'long' });
};

const formatHourLabel = (dt) => {
	if (language === 'es') return `${DAY3[luxDay(dt)]} ${dt.hour}h`;
	return dt.toLocaleString({ weekday: 'short', hour: 'numeric' });
};

const formatHeaderDate = (now) => {
	if (language === 'es') {
		return ` ${DAY3[luxDay(now)]} ${now.day.toString().padStart(2, ' ')} ${MON3[now.month - 1]}`;
	}
	return now.toFormat(' ccc LLL ') + now.day.toString().padStart(2, ' ');
};

const formatMonthDay = (dt) => {
	// Spanish order: day, then month. 14/12 rather than Dec 14.
	if (language === 'es') return dt.toFormat('d/L');
	return dt.toLocaleString({ month: 'short', day: 'numeric' });
};

const weekdayShort = (dt) => {
	if (language === 'es') return DAY3[luxDay(dt)];
	return dt.setLocale('en-US').toLocaleString({ weekday: 'short' });
};

// Header clock. Spanish uses 24-hour figures from the zone, not the browser's AM/PM.
const formatClock = (dt, withSeconds = true) => {
	if (language !== 'es') return null;
	return dt.toFormat(withSeconds ? 'HH:mm:ss' : 'HH:mm');
};

const travelForLine = (dt) => {
	if (language === 'es') return `para el ${DAYS[luxDay(dt)].toLowerCase()}`;
	return `For ${dt.setLocale('en-US').toLocaleString({ weekday: 'long' })}`;
};

const applyStatic = (root = document) => {
	root.querySelectorAll('[data-i18n]').forEach((el) => {
		const key = el.getAttribute('data-i18n');
		if (key) el.textContent = t(key);
	});
	root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
		const key = el.getAttribute('data-i18n-placeholder');
		if (key) el.placeholder = t(key);
	});
	root.querySelectorAll('[data-i18n-title]').forEach((el) => {
		const key = el.getAttribute('data-i18n-title');
		if (key) el.title = t(key);
	});
};

const applyDocument = () => {
	document.documentElement.lang = language === 'es' ? 'es' : language;
	document.documentElement.dataset.lang = language;
	applyStatic(document);
	if (language === 'es' && !document.getElementById('marine-es-layout')) {
		const style = document.createElement('style');
		style.id = 'marine-es-layout';
		// "VIENTOS:" is wider than "WINDS:" and pushed the second day off the row.
		style.textContent = '#marine-forecast-html .day-container{flex-shrink:0;white-space:nowrap}'
			+ '#marine-forecast-html .day{margin:0 4px;white-space:normal;vertical-align:top}'
			+ '#marine-forecast-html .title{margin-left:20px}';
		document.head.append(style);
	}
};

if (typeof document !== 'undefined') {
	applyDocument();
}

export {
	getLanguage,
	setLanguage,
	registerLanguage,
	t,
	localizeCondition,
	weekdayLong,
	formatHourLabel,
	formatHeaderDate,
	formatMonthDay,
	weekdayShort,
	formatClock,
	travelForLine,
	applyStatic,
	SUPPORTED,
};
