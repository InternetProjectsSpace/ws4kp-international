// Use Spanish-capable Star4000 v2 fonts when font-build/build_v2.py has been run.
// The originals stay responsible for every other character. v2 is only added for the
// accented letters and inverted punctuation, and only after the file is confirmed present.
const ACCENT_RANGE = 'U+00A1, U+00BF, U+00C1, U+00C9, U+00CD, U+00D1, U+00D3, U+00DA, U+00DC, U+00E1, U+00E9, U+00ED, U+00F1, U+00F3, U+00FA, U+00FC';

const FACES = [
	{ family: 'Star4000', files: ['Star4000-v2.woff2', 'Star4000-v2.ttf'] },
	{ family: 'Star4000 Extended', files: ['Star4000 Extended-v2.woff2', 'Star4000 Extended-v2.ttf'] },
	{ family: 'Star4000 Small', files: ['Star4000 Small-v2.woff2', 'Star4000 Small-v2.ttf'] },
	{ family: 'Star4000 Large Compressed', files: ['Star4000 Large Compressed-v2.woff2', 'Star4000 Large Compressed-v2.ttf'] },
	{ family: 'Star4000 Large', files: ['Star4000 Large-v2.woff2', 'Star4000 Large-v2.ttf'] },
];

const exists = async (url) => {
	try {
		const res = await fetch(url, { method: 'GET', cache: 'force-cache' });
		return res.ok;
	} catch {
		return false;
	}
};

const firstPresent = async (files) => {
	const checks = files.map(async (file) => ({ file, ok: await exists(`fonts/${encodeURI(file)}`) }));
	const results = await Promise.all(checks);
	return results.find((result) => result.ok)?.file;
};

const installOptionalFonts = async () => {
	if (typeof FontFace === 'undefined') return;
	await Promise.all(FACES.map(async ({ family, files }) => {
		const file = await firstPresent(files);
		if (!file) return;
		try {
			const face = new FontFace(family, `url("fonts/${encodeURI(file)}")`, { unicodeRange: ACCENT_RANGE });
			await face.load();
			document.fonts.add(face);
		} catch (error) {
			console.warn(`Optional font ${file} did not load`, error);
		}
	}));
};

if (typeof document !== 'undefined') {
	installOptionalFonts();
}

export default installOptionalFonts;
