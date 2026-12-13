// regional forecast and observations
// type 0 = observations, 1 = first forecast, 2 = second forecast
// With no custom city file this keeps the US/AK/HI map and the built-in city list.
// A custom list is laid out by latitude and longitude and is not forced onto the US map.
// Forecasts and current conditions come from one Open-Meteo batch.

import STATUS from './status.mjs';
import { distance as calcDistance } from './utils/calc.mjs';
import { getWeatherRegionalIconFromIconLink } from './icons.mjs';
import { preloadImg } from './utils/image.mjs';
import { DateTime } from '../vendor/auto/luxon.mjs';
import WeatherDisplay from './weatherdisplay.mjs';
import { registerDisplay } from './navigation.mjs';
import * as utils from './regionalforecast-utils.mjs';
import { getConditionText } from './utils/weather.mjs';
import { loadCityLists, displayName } from './utils/cities.mjs';
import fetchForecastBatch from './utils/openmeteo-batch.mjs';
import ConversionHelpers from './utils/conversionHelpers.mjs';
import { weekdayLong, getLanguage } from './i18n/index.mjs';

class RegionalForecast extends WeatherDisplay {
	constructor(navId, elemId) {
		super(navId, elemId, 'Regional Forecast', false);
		this.showOnProgress = false;
		this.timing.totalScreens = 3;
	}

	async getData(_weatherParameters) {
		if (!super.getData(_weatherParameters)) return;
		const weatherParameters = _weatherParameters ?? this.weatherParameters;
		const lists = await loadCityLists();

		if (lists.regional) {
			await this.loadCustom(lists.regional);
			return;
		}
		await this.loadBuiltinMap(weatherParameters);
	}

	async loadBuiltinMap(weatherParameters) {
		let baseMap = 'images/Basemap2.png';
		if (weatherParameters.state === 'HI') baseMap = 'images/HawaiiRadarMap4.png';
		else if (weatherParameters.state === 'AK') baseMap = 'images/AlaskaRadarMap6.png';
		this.elem.querySelector('.map').style.display = '';
		this.elem.querySelector('.map img').src = baseMap;
		this.customLayout = false;

		const offsetXY = { x: 240, y: 117 };
		const sourceXY = utils.getXYFromLatitudeLongitude(
			weatherParameters.latitude,
			weatherParameters.longitude,
			offsetXY.x,
			offsetXY.y,
			weatherParameters.state,
		);
		const minMaxLatLon = utils.getMinMaxLatitudeLongitude(
			sourceXY.x,
			sourceXY.y,
			offsetXY.x,
			offsetXY.y,
			weatherParameters.state,
		);

		let targetDistance = 2.5;
		if (weatherParameters.state === 'HI') targetDistance = 1;
		const stationInfoArray = Object.values(StationInfo).map((value) => ({ ...value, targetDistance }));
		const combinedCities = [...RegionalCities, ...stationInfoArray];

		const regionalCities = [];
		combinedCities.forEach((city) => {
			if (city.lat > minMaxLatLon.minLat && city.lat < minMaxLatLon.maxLat
				&& city.lon > minMaxLatLon.minLon && city.lon < minMaxLatLon.maxLon - 1) {
				const targetDist = city.targetDistance || 1;
				const okToAddCity = regionalCities.reduce((acc, testCity) => {
					const distance = calcDistance(city.lon, city.lat, testCity.lon, testCity.lat);
					return acc && distance >= targetDist;
				}, true);
				if (okToAddCity) regionalCities.push(city);
			}
		});

		const forecasts = await fetchForecastBatch(regionalCities.map((city) => ({
			name: city.city,
			latitude: city.lat,
			longitude: city.lon,
		})), REGIONAL_FIELDS);

		const regionalData = regionalCities.map((city, index) => {
			const forecast = forecasts[index];
			if (!forecast) return false;
			const cityXY = utils.getXYForCity(city, minMaxLatLon.maxLat, minMaxLatLon.minLon, weatherParameters.state);
			return buildCityPeriods(forecast, utils.formatCity(city.city), cityXY);
		}).filter(Boolean);

		if (regionalData.length === 0) {
			this.setStatus(STATUS.noData);
			return;
		}

		this.data = {
			regionalData, offsetXY, sourceXY, customLayout: false,
		};
		this.setStatus(STATUS.loaded);
	}

	async loadCustom(cities) {
		this.customLayout = true;
		this.elem.querySelector('.map').style.display = 'none';
		const positions = layoutCities(cities);
		const forecasts = await fetchForecastBatch(cities, REGIONAL_FIELDS);
		const regionalData = cities.map((city, index) => {
			const forecast = forecasts[index];
			if (!forecast) return false;
			const label = displayName(city);
			const name = label.length > 14 ? label.slice(0, 14) : label;
			return buildCityPeriods(forecast, name, positions[index]);
		}).filter(Boolean);

		if (regionalData.length === 0) {
			this.setStatus(STATUS.noData);
			return;
		}

		this.data = {
			regionalData, customLayout: true,
		};
		this.setStatus(STATUS.loaded);
	}

	drawCanvas() {
		super.drawCanvas();
		const {
			regionalData: data, sourceXY, offsetXY, customLayout,
		} = this.data;
		const titleTop = this.elem.querySelector('.title.dual .top');
		const titleBottom = this.elem.querySelector('.title.dual .bottom');
		const spanish = getLanguage() === 'es';
		if (this.screenIndex === 0) {
			titleTop.innerHTML = spanish ? 'Observaciones' : 'Regional';
			titleBottom.innerHTML = spanish ? 'Regionales' : 'Observations';
		} else {
			const period = data[0][this.screenIndex];
			const forecastDate = DateTime.fromISO(period.time, { setZone: true });
			const dayName = weekdayLong(forecastDate);
			titleTop.innerHTML = spanish ? 'Pronóstico para' : 'Forecast for';
			titleBottom.innerHTML = period.daytime ? dayName : `${dayName} ${spanish ? 'Noche' : 'Night'}`;
		}

		const map = this.elem.querySelector('.map');
		if (customLayout) {
			map.style.display = 'none';
		} else {
			map.style.display = '';
			const scale = 640 / (offsetXY.x * 2);
			map.style.transform = `scale(${scale}) translate(-${sourceXY.x}px, -${sourceXY.y}px)`;
		}

		const cities = data.map((city) => {
			const period = city[this.screenIndex];
			if (!period) return false;
			const fill = {
				icon: { type: 'img', src: iconFor(period) },
				city: period.name,
				temp: Math.round(ConversionHelpers.convertTemperatureUnits(period.temperature)),
			};
			const elem = this.fillTemplate('location', fill);
			elem.style.left = `${period.x}px`;
			elem.style.top = `${period.y}px`;
			return elem;
		}).filter(Boolean);

		const locationContainer = this.elem.querySelector('.location-container');
		locationContainer.innerHTML = '';
		locationContainer.append(...cities);
		this.finishDraw();
	}
}

const REGIONAL_FIELDS = {
	current: 'is_day,temperature_2m,weather_code',
	hourly: 'temperature_2m,weather_code,is_day',
	forecastHours: 36,
};

const iconFor = (period) => {
	const code = Number.isFinite(Number(period.weatherCode)) ? Number(period.weatherCode) : 0;
	const text = getConditionText(code);
	const src = getWeatherRegionalIconFromIconLink(text, period.daytime ? 1 : 0);
	preloadImg(src);
	return src;
};

// Current observation, then the next two day/night blocks after the one in progress.
const buildCityPeriods = (forecast, name, cityXY) => {
	const { current, hourly } = forecast;
	if (!current || !hourly?.time?.length || !Number.isFinite(current.temperature_2m)) return false;
	const upcoming = upcomingPeriods(hourly);
	if (upcoming.length < 2) return false;
	const observation = {
		daytime: current.is_day !== 0,
		temperature: current.temperature_2m,
		name,
		weatherCode: current.weather_code,
		x: cityXY.x,
		y: cityXY.y,
		time: current.time,
	};
	const located = (period) => ({
		...period,
		name,
		x: cityXY.x,
		y: cityXY.y,
	});
	return [observation, located(upcoming[0]), located(upcoming[1])];
};

const upcomingPeriods = (hourly) => {
	const {
		time, temperature_2m: temps, weather_code: codes, is_day: isDay,
	} = hourly;
	const now = Date.now();
	let start = time.findIndex((stamp) => new Date(stamp).getTime() >= now - 30 * 60 * 1000);
	if (start < 0) start = 0;
	const groups = [];
	while (start < time.length) {
		const dayFlag = isDay[start];
		let end = start + 1;
		while (end < time.length && isDay[end] === dayFlag) end += 1;
		groups.push({ start, end, daytime: dayFlag === 1 });
		start = end;
	}
	// groups[0] still contains "now"; the regional screens show the following periods
	return groups.slice(1, 3).map((group) => {
		const sliceTemps = temps.slice(group.start, group.end).filter((value) => Number.isFinite(value));
		const sliceCodes = codes.slice(group.start, group.end);
		const temperature = group.daytime
			? Math.max(...sliceTemps)
			: Math.min(...sliceTemps);
		return {
			daytime: group.daytime,
			temperature,
			weatherCode: sliceCodes[Math.floor(sliceCodes.length / 2)],
			time: time[group.start],
		};
	}).filter((period) => Number.isFinite(period.temperature));
};

// Spread a custom list across the screen. North is up.
const layoutCities = (cities) => {
	const lats = cities.map((city) => city.latitude);
	const lons = cities.map((city) => city.longitude);
	const minLat = Math.min(...lats);
	const maxLat = Math.max(...lats);
	const minLon = Math.min(...lons);
	const maxLon = Math.max(...lons);
	const latSpan = Math.max(0.5, maxLat - minLat);
	const lonSpan = Math.max(0.5, maxLon - minLon);
	const placed = [];
	return cities.map((city) => {
		const x = 70 + ((city.longitude - minLon) / lonSpan) * 480;
		let y = 36 + ((maxLat - city.latitude) / latSpan) * 230;
		placed.forEach((other) => {
			if (Math.abs(other.x - x) < 90 && Math.abs(other.y - y) < 48) {
				y = Math.min(280, y + 36);
			}
		});
		const point = { x, y };
		placed.push(point);
		return point;
	});
};

registerDisplay(new RegionalForecast(6, 'regional-forecast'));
