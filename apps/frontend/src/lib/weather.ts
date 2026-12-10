import { Capacitor, CapacitorHttp } from '@capacitor/core';

export type WeatherKind =
  | 'sunny'
  | 'moon'
  | 'partly-cloudy'
  | 'cloudy'
  | 'rain'
  | 'snow'
  | 'thunder'
  | 'fog';

export interface WeatherSnapshot {
  city: string;
  temperatureC: number;
  weatherCode: number;
  conditionText: string;
  kind: WeatherKind;
  isDay: boolean;
  fetchedAt: number;
}

const WEATHER_CACHE_KEY = 'gonote.weather.cache';
const NOTE_WEATHER_KEY = 'gonote.note.weather';
const CACHE_TTL_MS = 15 * 60 * 1000;

async function httpGetJson(url: string): Promise<Record<string, unknown>> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.request({
      url,
      method: 'GET',
      connectTimeout: 8000,
      readTimeout: 10000,
    });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`HTTP ${res.status}`);
    }
    if (typeof res.data === 'string') {
      return JSON.parse(res.data) as Record<string, unknown>;
    }
    return (res.data ?? {}) as Record<string, unknown>;
  }

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as Record<string, unknown>;
}

export function mapWmoCode(
  code: number,
  isDay: boolean,
): { conditionText: string; kind: WeatherKind } {
  if (code === 0) {
    return { conditionText: isDay ? '晴' : '晴夜', kind: isDay ? 'sunny' : 'moon' };
  }
  if (code === 1 || code === 2) {
    return { conditionText: '多云', kind: 'partly-cloudy' };
  }
  if (code === 3) {
    return { conditionText: '阴天', kind: 'cloudy' };
  }
  if (code === 45 || code === 48) {
    return { conditionText: '有雾', kind: 'fog' };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { conditionText: '下雨', kind: 'rain' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { conditionText: '下雪', kind: 'snow' };
  }
  if (code >= 95) {
    return { conditionText: '雷雨', kind: 'thunder' };
  }
  return { conditionText: '多云', kind: 'partly-cloudy' };
}

async function getLocationCoords(): Promise<{ lat: number; lon: number; city?: string }> {
  if (Capacitor.isNativePlatform()) {
    try {
      const { Geolocation } = await import('@capacitor/geolocation');
      const perm = await Geolocation.checkPermissions();
      if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
        await Geolocation.requestPermissions();
      }
      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: false,
        timeout: 7000,
      });
      return { lat: pos.coords.latitude, lon: pos.coords.longitude };
    } catch {
      // fallback to IP location below
    }
  } else if (typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 6000,
          maximumAge: 300000,
        });
      });
      return { lat: pos.coords.latitude, lon: pos.coords.longitude };
    } catch {
      // fallback to IP location below
    }
  }

  // IP geolocation fallback when GPS permission is denied or unavailable
  const ipData = await httpGetJson('https://get.geojs.io/v1/ip/geo.json');
  const lat = Number(ipData.latitude);
  const lon = Number(ipData.longitude);
  const city = typeof ipData.city === 'string' && ipData.city.trim() ? ipData.city.trim() : undefined;
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    return { lat, lon, city };
  }
  throw new Error('无法获取当前位置');
}

async function resolveCityName(lat: number, lon: number, fallbackCity?: string): Promise<string> {
  if (fallbackCity) return fallbackCity;
  try {
    const geo = await httpGetJson(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=zh`,
    );
    const city =
      (typeof geo.city === 'string' && geo.city.trim()) ||
      (typeof geo.locality === 'string' && geo.locality.trim()) ||
      (typeof geo.principalSubdivision === 'string' && geo.principalSubdivision.trim()) ||
      '';
    if (city) return city;
  } catch {
    // ignore reverse geocode failure
  }
  return '当前位置';
}

export function readCachedWeather(): WeatherSnapshot | null {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WeatherSnapshot;
    if (typeof parsed?.temperatureC === 'number' && typeof parsed?.fetchedAt === 'number') {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function fetchCurrentWeather(forceRefresh = false): Promise<WeatherSnapshot> {
  const cached = readCachedWeather();
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached;
  }

  const { lat, lon, city: ipCity } = await getLocationCoords();
  const [forecast, city] = await Promise.all([
    httpGetJson(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day&timezone=auto`,
    ),
    resolveCityName(lat, lon, ipCity),
  ]);

  const current = (forecast.current ?? {}) as Record<string, unknown>;
  const temp = Math.round(Number(current.temperature_2m ?? 20));
  const code = Number(current.weather_code ?? 0);
  const isDay = Number(current.is_day ?? 1) === 1;
  const mapped = mapWmoCode(code, isDay);

  const snapshot: WeatherSnapshot = {
    city,
    temperatureC: Number.isFinite(temp) ? temp : 20,
    weatherCode: Number.isFinite(code) ? code : 0,
    conditionText: mapped.conditionText,
    kind: mapped.kind,
    isDay,
    fetchedAt: Date.now(),
  };

  try {
    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore
  }
  return snapshot;
}

export function formatWeatherSummary(w: WeatherSnapshot): string {
  return `${w.city} · ${w.conditionText} ${w.temperatureC}°C`;
}

export function getWeatherGreeting(kind: WeatherKind, temperatureC: number): string {
  const tempTip =
    temperatureC <= 10
      ? '外面有点凉，记得多添一件暖和的外套哦~'
      : temperatureC >= 30
        ? '天气比较炎热，记得多喝水、注意防晒呀~'
        : '';

  const baseMap: Record<WeatherKind, string> = {
    sunny: '阳光正好，微风不燥，适合记录今天的闪光小事 ✨',
    moon: '夜色温柔，星星陪着你，忙完记得早点休息呀 🌙',
    'partly-cloudy': '云朵软绵绵地飘着，愿你今天也有好心情 ☁️',
    cloudy: '阴天也很适合泡一杯热茶，安静写点笔记吧 🍵',
    rain: '外面在下雨，听着雨声记账整理，别忘了带伞哦 ☔',
    snow: '下雪啦！注意脚下防滑，手脚都要暖暖的 ❄️',
    thunder: '雷雨天待在室内最安全，安心整理今天的收获吧 ⚡',
    fog: '今天有些雾蒙蒙的，出门请注意安全、慢慢走呀 🌫️',
  };

  const base = baseMap[kind] ?? baseMap['partly-cloudy'];
  return tempTip ? `${base} ${tempTip}` : base;
}

function readNoteWeatherMap(): Record<string, WeatherSnapshot> {
  try {
    const raw = localStorage.getItem(NOTE_WEATHER_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, WeatherSnapshot>) : {};
  } catch {
    return {};
  }
}

export function saveNoteWeather(noteId: string, weather: WeatherSnapshot): void {
  const map = readNoteWeatherMap();
  map[noteId] = weather;
  try {
    localStorage.setItem(NOTE_WEATHER_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function getNoteWeather(noteId: string): WeatherSnapshot | undefined {
  return readNoteWeatherMap()[noteId];
}

export function removeNoteWeather(noteId: string): void {
  const map = readNoteWeatherMap();
  if (noteId in map) {
    delete map[noteId];
    try {
      localStorage.setItem(NOTE_WEATHER_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }
}
