// hourly forecast list

import STATUS from './status.mjs';
import { DateTime } from '../vendor/auto/luxon.mjs';
import { getWeatherRegionalIconFromIconLink } from './icons.mjs';
import { directionToNSEW } from './utils/calc.mjs';
import WeatherDisplay from './weatherdisplay.mjs';
import { registerDisplay } from './navigation.mjs';
import { getConditionText } from './utils/weather.mjs';
import { loadData } from '../index.mjs';

import ConversionHelpers from './utils/conversionHelpers.mjs';
import settings from './settings.mjs';
import { t, formatHourLabel } from './i18n/index.mjs';

// One tick is one 30 fps frame at the default speed (baseDelay * 1.0 = 1000/30).
// The list then moves hourlyPxPerTick screen pixels per frame, from a requestAnimationFrame
// clock, so a scaled kiosk does not alternate 1 px and 2 px steps.

class Hourly extends WeatherDisplay {
	constructor(navId, elemId, defaultActive) {
		// special height and width for scrolling
		super(navId, elemId, 'Hourly Forecast', defaultActive);

		// set up the timing. 1000/30 ms * speed 1.0 is one tick per 30 fps frame.
		this.timing.baseDelay = 1000 / 30;
		// 24 hours = 6 pages
		const pages = 4; // first page is already displayed, last page doesn't happen
		const timingStep = 75 * 4;
		this.timing.delay = [150 + timingStep];
		// add additional pages
		for (let i = 0; i < pages; i += 1) this.timing.delay.push(timingStep);
		// add the final 3 second delay
		this.timing.delay.push(150);
	}

	async getData(weatherParameters) {
		const superResult = super.getData(weatherParameters);

		if (weatherParameters == null) loadData();
		this.data = await parseForecast(weatherParameters);

		this.getDataCallback();

		// stop here if we're disabled
		if (!superResult) return;

		this.setStatus(STATUS.loaded);

		if (this.data) this.drawLongCanvas();
	}

	async drawLongCanvas() {
		// get the list element and populate
		const list = this.elem.querySelector('.hourly-lines');
		list.innerHTML = '';

		const startingHour = DateTime.local();

		const lines = this.data.map((data, index) => {
			const fillValues = {};

			// hour
			const hour = startingHour.plus({ hours: index });
			fillValues.hour = formatHourLabel(hour);

			// temperatures, convert to strings with no decimal
			const temperature = Math.round(ConversionHelpers.convertTemperatureUnits(data.temperature)).toString().padStart(3);
			const feelsLike = Math.round(ConversionHelpers.convertTemperatureUnits(data.apparentTemperature)).toString().padStart(3);
			fillValues.temp = temperature;
			// only plot apparent temperature if there is a difference
			// if (temperature !== feelsLike) line.querySelector('.like').innerHTML = feelsLike;
			if (temperature !== feelsLike) fillValues.like = feelsLike;

			// wind
			let wind = t('Calm');
			if (data.windSpeed > 0) {
				const windSpeed = Math.round(ConversionHelpers.convertWindUnits(data.windSpeed)).toString();
				const windDirection = directionToNSEW(data.windDirection);
				wind = windDirection + (Array(6 - windDirection.length - windSpeed.length).join(' ')) + windSpeed;
			}
			fillValues.wind = wind;

			// image
			fillValues.icon = { type: 'img', src: data.icon };

			return this.fillTemplate('hourly-row', fillValues);
		});

		list.append(...lines);

		// Lengthen the scroll so the list reaches the bottom. A fixed delay stopped a few rows short.
		// Counts: 150 lead-in, then one count per screen pixel of travel, then a 150-count hold.
		const rowCount = list.querySelectorAll('.hourly-row').length;
		const listHeight = Math.max(list.offsetHeight, rowCount * 72 + 10);
		const maxOffset = Math.max(0, listHeight - 289);
		const px = pxPerTick();
		const neededTotal = 150 + Math.ceil((maxOffset * screenScale()) / px) + 150;
		const delays = this.timing.delay;
		const total = delays.reduce((sum, value) => sum + value, 0);
		if (neededTotal > total) {
			delays[delays.length - 2] += neededTotal - total;
			this.calcNavTiming();
		}
	}

	drawCanvas() {
		super.drawCanvas();
		this.finishDraw();
	}

	showCanvas() {
		// special to hourly to draw the remainder of the canvas
		this.drawCanvas();
		super.showCanvas();
	}

	// screen index change callback just runs the base count callback
	screenIndexChange() {
		this.baseCountChange(this.navBaseCount);
	}

	pxApply() {
		const lines = this.elem.querySelector('.hourly-lines');
		if (!lines) return;
		const scale = screenScale();
		const msPerTick = this.timing.baseDelay * settings.speed.value;
		const ticks = (performance.now() - this.pxAnchor) / msPerTick;
		const maxScreen = Math.max(0, Math.floor((lines.offsetHeight - 289) * scale));
		const pos = Math.max(0, Math.min(maxScreen, Math.floor((ticks - 150) * pxPerTick())));
		if (pos !== this.pxLast || scale !== this.pxScaleLast) {
			lines.style.willChange = 'transform';
			lines.style.transform = `translate3d(0,${-pos / scale}px,0)`;
			this.pxLast = pos;
			this.pxScaleLast = scale;
		}
	}

	// The navigation count only (re)syncs the time base. Frames come from requestAnimationFrame.
	baseCountChange(count) {
		const msPerTick = this.timing.baseDelay * settings.speed.value;
		if (this.pxAnchor === undefined || count < (this.pxLastCount ?? 0) || count <= 1) {
			this.pxAnchor = performance.now() - count * msPerTick;
		}
		this.pxLastCount = count;
		const main = this.elem.querySelector('.main');
		if (main) main.scrollTop = 0;
		this.pxApply();
		if (!this.pxRaf) {
			const step = () => {
				if (!this.active) {
					this.pxRaf = 0;
					return;
				}
				this.pxApply();
				this.pxRaf = requestAnimationFrame(step);
			};
			this.pxRaf = requestAnimationFrame(step);
		}
	}

	// make data available outside this class
	// promise allows for data to be requested before it is available
	async getCurrentData(stillWaiting) {
		if (stillWaiting) this.stillWaitingCallbacks.push(stillWaiting);
		return new Promise((resolve) => {
			if (this.data) resolve(this.data);
			// data not available, put it into the data callback queue
			this.getDataCallbacks.push(() => resolve(this.data));
		});
	}
}

const getCurrentWeatherByHourFromTime = (data) => {
	const currentTime = new Date();
	const onlyDate = currentTime.toLocaleDateString('en-CA', { timeZone: data.timeZone }).split('T')[0] ?? currentTime.toLocaleDateString('en-CA', { timeZone: data.timeZone }); // Extracts "YYYY-MM-DD"

	const availableTimes = data.forecast[onlyDate].hours;
	const nextDate = DateTime.fromISO(onlyDate).plus({ days: 1 }).toISODate();

	const availableTimesNextDay = data.forecast[nextDate]?.hours || [];
	const allAvailableTimes = [...availableTimes, ...availableTimesNextDay];

	let closestIndex = 0;
	let closestTime = availableTimes[0];
	let minDiff = Math.abs(new Date(closestTime.time) - currentTime);

	availableTimes.forEach((entry, index) => {
		const diff = Math.abs(new Date(entry.time) - currentTime);
		if (diff < minDiff) {
			minDiff = diff;
			closestTime = entry;
			closestIndex = index;
		}
	});

	return { closestTime, index: closestIndex, todayAndTomorrow: allAvailableTimes };
};

// extract specific values from forecast and format as an array
const parseForecast = (data) => {
	if (!data) return;
	const currentForecast = getCurrentWeatherByHourFromTime(data);

	// Split today's date at the returned hourly index and iterate through 'todayAndTomorrow' from currentForecast to create hourly rows
	const iterableHourlyData = currentForecast.todayAndTomorrow.slice(currentForecast.index).map((hour) => ({
		temperature: hour.temperature_2m,
		apparentTemperature: hour.apparent_temperature,
		windSpeed: hour.wind_speed_10m,
		windDirection: hour.wind_direction_10m,
		probabilityOfPrecipitation: hour.precipitation_probability,
		skyCover: hour.cloud_cover,
		icon: getWeatherRegionalIconFromIconLink(getConditionText(hour.weather_code), hour.is_day),
		// is_day appears to be "buggy," in that it uses the calling application's IP/location to
		// determine whether is_day is day or night relative to the calling machine's timezone....
		isDay: hour.is_day,
	}));

	// eslint-disable-next-line consistent-return
	return iterableHourlyData;
};

// Page scale from the kiosk resize (#container { transform: scale(n) }).
const screenScale = () => {
	const transform = document.querySelector('#container')?.style.transform || '';
	const match = transform.match(/scale\(([\d.]+)\)/);
	return match ? parseFloat(match[1]) : 1;
};

const pxPerTick = () => {
	const value = Number(settings.hourlyPxPerTick?.value);
	return value === 2 ? 2 : 1;
};

// register display
const display = new Hourly(3, 'hourly', true);
registerDisplay(display);

export default display.getCurrentData.bind(display);
