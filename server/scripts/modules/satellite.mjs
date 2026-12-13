// Optional Regional Satellite screen. Radar stays as it is.
// Frames are produced on the host by satellite/goes-ssa-fetch.py and served from scripts/goes-ssa/
// (or the framesPath in the satellite config). The screen is off until the playlist checkbox is enabled,
// and it is skipped when the newest frame is missing or stale.
import STATUS from './status.mjs';
import WeatherDisplay from './weatherdisplay.mjs';
import { registerDisplay } from './navigation.mjs';
import { DateTime } from '../vendor/auto/luxon.mjs';
import { getConditionText } from './utils/weather.mjs';
import { getWeatherIconFromIconLink } from './icons.mjs';
import { t, getLanguage, formatClock } from './i18n/index.mjs';

class Satellite extends WeatherDisplay {
	static frameCount = 12;

	static maxAgeMs = 3 * 3600 * 1000;

	static retryMs = 15 * 1000;

	static refreshMs = 10 * 60 * 1000;

	static fetchTimeoutMs = 25 * 1000;

	static iterationCount = 4;

	static holdFrames = 3;

	constructor(navId, elemId) {
		super(navId, elemId, 'Regional Satellite', false);
		this.okToDrawCurrentConditions = false;
		this.okToDrawCurrentDateTime = false;
		this.mapFrames = [];
		this.frameImages = {};
		this.animationPosition = 0;
		this.timing.baseDelay = 500;
		this.timing.delay = 1;
		this.timing.totalScreens = 1;
		this.framesPath = 'scripts/goes-ssa/';
		this.productLabel = 'GOES-19';
	}

	static createWeatherIconHTML(weatherCode, temperature, cityName, timeZone) {
		const text = getConditionText(parseInt(weatherCode, 10));
		const icon = getWeatherIconFromIconLink(text, timeZone);
		const temp = Math.round(temperature);
		return `
			<div class="city-marker" style="text-align:center;color:#fff;font-family:Arial,sans-serif;">
				<div style="font-weight:bold;">${cityName}</div>
				<img src="${icon || ''}" alt="" style="height:48px;" />
				<div style="font-size:22px;">${temp}</div>
			</div>`;
	}

	ensureStage(width, height) {
		const map = this.elem.querySelector('#sat-map');
		if (!map) return null;
		if (!this.stage || !map.contains(this.stage) || this.stageWidth !== width) {
			map.innerHTML = '';
			map.style.position = 'relative';
			map.style.overflow = 'hidden';
			map.style.background = '#000';
			map.style.height = '367px';
			this.stage = document.createElement('div');
			this.stage.className = 'goes-stage';
			this.stage.style.cssText = `position:absolute;left:50%;top:0;width:${width}px;height:${height}px;transform:translateX(-50%);`;
			this.frameLayer = document.createElement('div');
			this.frameLayer.style.cssText = 'position:absolute;inset:0;';
			this.markerLayer = document.createElement('div');
			this.markerLayer.style.cssText = 'position:absolute;left:0;top:0;z-index:5;pointer-events:none;';
			this.stage.append(this.frameLayer, this.markerLayer);
			map.append(this.stage);
			this.frameImages = {};
			this.stageWidth = width;
			this.stageHeight = height;
		}
		return this.stage;
	}

	drawCityMarker(manifest) {
		const wp = this.weatherParameters;
		if (!this.markerLayer || !wp) return;
		try {
			const todayKey = DateTime.now().setZone(wp.timeZone).toFormat('yyyy-MM-dd');
			const icon = wp.forecast?.[todayKey]?.weather_code;
			const x = manifest?.city?.x ?? this.fallbackCity?.x ?? (this.stageWidth / 2);
			const y = manifest?.city?.y ?? this.fallbackCity?.y ?? (this.stageHeight / 2);
			const name = manifest?.city?.name || wp.city;
			this.markerLayer.innerHTML = `
				<div style="position:absolute;left:${x - 4}px;top:${y - 4}px;width:8px;height:8px;background:#ff0;border:2px solid #000;border-radius:50%;"></div>
				<div style="position:absolute;left:${x - 60}px;top:${y - 60}px;width:140px;height:120px;">
					${icon !== undefined && wp.Temperature !== undefined ? Satellite.createWeatherIconHTML(icon, wp.Temperature, name, wp.timeZone) : ''}
				</div>`;
		} catch (error) {
			console.warn('Satellite city marker failed:', error);
		}
	}

	updateTimestamp(frame) {
		const timeElem = this.elem.querySelector('.sat-info .time');
		if (timeElem && frame?.time) {
			const frameTime = DateTime.fromSeconds(frame.time).setZone(this.weatherParameters?.timeZone || 'UTC');
			const clock = formatClock(frameTime, false) || frameTime.toLocaleString(DateTime.TIME_SIMPLE);
			const suffix = getLanguage() === 'es' ? ' HS' : '';
			timeElem.innerHTML = `${t('PAST')}: ${clock}${suffix}`;
		}
	}

	applyLabels() {
		const top = this.elem.querySelector('.title.dual .top');
		const bottom = this.elem.querySelector('.title.dual .bottom');
		const product = this.elem.querySelector('.sat-header');
		if (top) top.textContent = t('title.sat.top');
		if (bottom) bottom.textContent = t('title.sat.bottom');
		if (product) product.textContent = this.productLabel;
	}

	static parseFrameTime(iso, file) {
		let parsed = Date.parse(iso);
		if (!Number.isFinite(parsed)) {
			const match = /^(\d{4})(\d{3})(\d{2})(\d{2})/.exec(file ?? '');
			if (!match) return null;
			parsed = Date.UTC(+match[1], 0, +match[2], +match[3], +match[4]);
		}
		return parsed / 1000;
	}

	async getSatData() {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), Satellite.fetchTimeoutMs);
		try {
			const response = await fetch(`${this.framesPath}frames.json`, { signal: controller.signal, cache: 'no-store' });
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const data = await response.json();
			const frames = (Array.isArray(data?.frames) ? data.frames : [])
				.map((frame) => ({ file: frame.file, sha1: frame.sha1, time: Satellite.parseFrameTime(frame.time, frame.file) }))
				.filter((frame) => frame.file && Number.isFinite(frame.time))
				.sort((a, b) => a.time - b.time)
				.slice(-Satellite.frameCount);
			if (frames.length === 0) throw new Error('no frames');
			const ageMs = Date.now() - frames[frames.length - 1].time * 1000;
			if (ageMs > Satellite.maxAgeMs) throw new Error(`newest frame is ${Math.round(ageMs / 60000)} min old`);
			if (frames.length > 1 && new Set(frames.map((frame) => frame.sha1 ?? frame.file)).size === 1) {
				throw new Error('all frames identical');
			}
			await Promise.all(frames.map((frame) => new Promise((resolve, reject) => {
				const img = new Image();
				img.onload = () => { frame.img = img; resolve(); };
				img.onerror = () => reject(new Error(`image ${frame.file} failed`));
				img.src = `${this.framesPath}${frame.file}`;
			})));
			return { manifest: data, frames };
		} catch (error) {
			console.warn(`Regional Satellite unavailable (${error.message}); skipped, re-checking in ${Satellite.retryMs / 1000}s`);
			return null;
		} finally {
			clearTimeout(timer);
		}
	}

	scheduleSatCheck(delayMs) {
		if (this.satCheckTimer) clearTimeout(this.satCheckTimer);
		this.satCheckTimer = setTimeout(() => this.checkSat(), delayMs);
	}

	async checkSat() {
		this.satCheckTimer = undefined;
		if (this.satChecking) return;
		if (!this.isEnabled) return;
		this.satChecking = true;
		let api = null;
		try {
			api = await this.getSatData();
		} finally {
			this.satChecking = false;
		}
		if (!api) {
			if (this.status !== STATUS.noData) this.setStatus(STATUS.noData);
			this.scheduleSatCheck(Satellite.retryMs);
			return;
		}
		const key = api.frames.map((frame) => frame.file).join(',');
		const changed = key !== this.satKey || this.mapFrames.length === 0;
		if (changed && this.active) {
			this.scheduleSatCheck(Satellite.retryMs);
			return;
		}
		if (changed) {
			this.satKey = key;
			this.initializeFrames(api);
		}
		if (this.status !== STATUS.loaded) this.setStatus(STATUS.loaded);
		this.scheduleSatCheck(Satellite.refreshMs);
	}

	initializeFrames(api) {
		const [width, height] = [
			api.manifest?.width || this.outputSize?.[0] || 854,
			api.manifest?.height || this.outputSize?.[1] || 367,
		];
		if (!this.ensureStage(width, height)) return;
		const wanted = new Set(api.frames.map((frame) => frame.file));
		Object.entries(this.frameImages).forEach(([file, img]) => {
			if (!wanted.has(file)) { img.remove(); delete this.frameImages[file]; }
		});
		api.frames.forEach((frame) => {
			if (this.frameImages[frame.file]) return;
			const img = frame.img ?? new Image();
			if (!frame.img) img.src = `${this.framesPath}${frame.file}`;
			img.alt = '';
			img.style.cssText = `position:absolute;left:0;top:0;width:${width}px;height:${height}px;visibility:hidden;`;
			this.frameLayer.append(img);
			this.frameImages[frame.file] = img;
		});
		const pass = api.frames.concat(Array(Satellite.holdFrames).fill(api.frames[api.frames.length - 1]));
		this.mapFrames = Array(Satellite.iterationCount).fill(pass).flat();
		this.timing.totalScreens = this.mapFrames.length;
		this.calcNavTiming();
		if (api.manifest?.product) {
			const match = /GOES-\d+/.exec(api.manifest.product);
			if (match) {
				const [label] = match;
				this.productLabel = label;
			}
		}
		this.applyLabels();
		this.drawCityMarker(api.manifest);
		this.showFrame(this.mapFrames.length - 1);
	}

	showFrame(position) {
		if (this.mapFrames.length === 0) return;
		const index = ((position % this.mapFrames.length) + this.mapFrames.length) % this.mapFrames.length;
		const frame = this.mapFrames[index];
		Object.entries(this.frameImages).forEach(([file, img]) => {
			img.style.visibility = file === frame.file ? 'visible' : 'hidden';
		});
		this.animationPosition = index;
		this.updateTimestamp(frame);
	}

	async getData(weatherParameters) {
		const superResult = super.getData(weatherParameters);
		if (!superResult) return;
		const config = await loadSatelliteConfig();
		if (config.framesPath) this.framesPath = config.framesPath.endsWith('/') ? config.framesPath : `${config.framesPath}/`;
		if (config.productLabel) this.productLabel = config.productLabel;
		if (Array.isArray(config.outputSize)) this.outputSize = config.outputSize;
		if (config.city) this.fallbackCity = config.city;
		this.applyLabels();
		this.satKey = undefined;
		if (this.satCheckTimer) clearTimeout(this.satCheckTimer);
		this.satCheckTimer = undefined;
		await this.checkSat();
	}

	screenIndexChange(screenIndex) {
		if (this.mapFrames.length > 0) this.showFrame(screenIndex);
	}

	async drawCanvas() {
		super.drawCanvas();
		this.applyLabels();
		if (this.mapFrames.length > 0) this.showFrame(this.screenIndex);
		this.finishDraw();
	}
}

const loadSatelliteConfig = async () => {
	const params = new URLSearchParams(window.location.search);
	const name = params.get('satellite');
	const url = name ? `/api/satellite?name=${encodeURIComponent(name)}` : '/api/satellite';
	try {
		const res = await fetch(url, { cache: 'no-store' });
		if (res.ok) return res.json();
	} catch (error) {
		console.warn('Satellite config API unavailable', error);
	}
	if (name && /^[A-Za-z0-9][A-Za-z0-9_-]{0,40}$/.test(name)) {
		try {
			const res = await fetch(`/configs/satellite/${name}.json`, { cache: 'no-store' });
			if (res.ok) return { enabled: true, ...(await res.json()) };
		} catch {
			/* example file missing */
		}
	}
	return { enabled: false };
};

registerDisplay(new Satellite(14, 'satellite'));
