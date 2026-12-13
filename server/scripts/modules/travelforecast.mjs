// travel forecast display
// Cities come from a user config (name, latitude, longitude, optional label) or, with no config,
// the built-in US list in server/scripts/data/travelcities.js. Forecasts are one Open-Meteo batch.
import STATUS from './status.mjs';
import { getWeatherRegionalIconFromIconLink } from './icons.mjs';
import { getConditionText } from './utils/weather.mjs';
import { DateTime } from '../vendor/auto/luxon.mjs';
import WeatherDisplay from './weatherdisplay.mjs';
import { registerDisplay } from './navigation.mjs';
import { loadCityLists, displayName } from './utils/cities.mjs';
import fetchForecastBatch from './utils/openmeteo-batch.mjs';
import ConversionHelpers from './utils/conversionHelpers.mjs';
import { t, travelForLine } from './i18n/index.mjs';

const buildTiming = (count) => {
	const pagesFloat = count / 4;
	const pages = Math.max(0, Math.floor(pagesFloat) - 2);
	const timingStep = 75 * 4;
	const delay = [150 + timingStep];
	for (let i = 0; i < pages; i += 1) delay.push(timingStep);
	delay.push(150);
	return delay;
};

class TravelForecast extends WeatherDisplay {
	constructor(navId, elemId, defaultActive) {
		super(navId, elemId, 'Travel Forecast', defaultActive);
		this.showOnProgress = false;
		this.timing.baseDelay = 20;
		const count = (typeof TravelCities !== 'undefined') ? TravelCities.length : 20;
		this.timing.delay = buildTiming(count);
	}

	async getData() {
		if (!super.getData()) return;
		const lists = await loadCityLists();
		this.cities = lists.travel;
		this.timing.delay = buildTiming(this.cities.length);
		this.calcNavTiming();

		const forecasts = await fetchForecastBatch(this.cities, {
			current: 'is_day,temperature_2m,weather_code',
			daily: 'weather_code,temperature_2m_max,temperature_2m_min',
			forecastDays: 2,
		});

		this.data = this.cities.map((city, index) => {
			const forecast = forecasts[index];
			const row = rowFromForecast(city, forecast);
			if (!row) return { name: displayName(city), error: true };
			return row;
		});

		const hasData = this.data.some((forecast) => Number.isFinite(forecast.high));
		if (!hasData) {
			this.setStatus(STATUS.noData);
			return;
		}

		this.setStatus(STATUS.loaded);
		this.drawLongCanvas();
	}

	async drawLongCanvas() {
		const list = this.elem.querySelector('.travel-lines');
		list.innerHTML = '';
		const lines = this.data.map((city) => {
			if (city.error) return false;
			const fillValues = {};
			if (Number.isFinite(city.high) && Number.isFinite(city.low)) {
				fillValues.city = city.name;
				fillValues.low = Math.round(ConversionHelpers.convertTemperatureUnits(city.low)).toString();
				fillValues.high = Math.round(ConversionHelpers.convertTemperatureUnits(city.high)).toString();
				fillValues.icon = { type: 'img', src: city.icon };
			} else {
				fillValues.city = city.name;
				fillValues.error = t('NO TRAVEL DATA AVAILABLE');
			}
			return this.fillTemplate('travel-row', fillValues);
		}).filter((row) => row);
		list.append(...lines);

		// Same bottom-of-list fix as the hourly screen: the fixed delays used to stop short.
		const rowCount = list.querySelectorAll('.travel-row').length;
		const listHeight = Math.max(list.offsetHeight, rowCount * 72 + 10);
		const maxOffset = Math.max(0, listHeight - 289);
		const neededTotal = 150 + maxOffset + 150;
		const delays = this.timing.delay;
		const total = delays.reduce((sum, value) => sum + value, 0);
		if (neededTotal > total) {
			delays[delays.length - 2] += neededTotal - total;
			this.calcNavTiming();
		}
	}

	async drawCanvas() {
		super.drawCanvas();
		const top = this.elem.querySelector('.header .title.dual .top');
		const bottom = this.elem.querySelector('.header .title.dual .bottom');
		const day = travelDay(this.data);
		if (top) top.innerHTML = t('Travel Forecast');
		if (bottom && day) bottom.innerHTML = travelForLine(day);
		this.finishDraw();
	}

	async showCanvas() {
		await this.drawCanvas();
		super.showCanvas();
	}

	screenIndexChange() {
		this.baseCountChange(this.navBaseCount);
	}

	baseCountChange(count) {
		let offsetY = Math.min(this.elem.querySelector('.travel-lines').offsetHeight - 289, (count - 150));
		if (offsetY < 0) offsetY = 0;
		this.elem.querySelector('.main').scrollTo(0, offsetY);
	}
}

// Nighttime at the city: show tomorrow's daytime high/low. Daytime: show today's.
const rowFromForecast = (city, forecast) => {
	const daily = forecast?.daily;
	if (!daily?.time?.length || !daily.temperature_2m_max || !daily.temperature_2m_min) return null;
	let isDay = forecast.current?.is_day;
	if (isDay !== 0 && isDay !== 1 && forecast.timezone) {
		const { hour } = DateTime.now().setZone(forecast.timezone);
		isDay = (hour >= 7 && hour < 19) ? 1 : 0;
	}
	const index = isDay === 0 && daily.time.length > 1 ? 1 : 0;
	const { temperature_2m_max: highs, temperature_2m_min: lows } = daily;
	const high = highs[index];
	const low = lows[index];
	const code = daily.weather_code?.[index];
	if (!Number.isFinite(high) || !Number.isFinite(low)) return null;
	const text = Number.isFinite(code) ? getConditionText(code) : 'Clear sky';
	return {
		name: displayName(city),
		today: index === 0,
		high,
		low,
		timeZone: forecast.timezone,
		// Travel cities show the day's condition, so the icon is the daytime one.
		icon: getWeatherRegionalIconFromIconLink(text, 1),
	};
};

const travelDay = (cities) => {
	const city = cities.find((row) => row && !row.error && row.timeZone);
	if (!city) return null;
	return DateTime.now().setZone(city.timeZone).plus({ days: city.today ? 0 : 1 });
};

registerDisplay(new TravelForecast(5, 'travel', false));
