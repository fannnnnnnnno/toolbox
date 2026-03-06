import { NextRequest, NextResponse } from "next/server";

async function reverseGeocode(lat: number, lon: number) {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&zoom=14&addressdetails=1`,
    { headers: { "User-Agent": "Toolbox/1.0", "Accept-Language": "id,en" } }
  );
  const data = await res.json();
  const a = data.address ?? {};
  const city =
    a.city || a.town || a.municipality ||
    a.village || a.hamlet || a.suburb ||
    a.county || a.state || "Lokasi tidak diketahui";
  const district =
    a.village !== city ? (a.village || null) :
    a.suburb !== city ? (a.suburb || null) :
    a.city_district || a.district || null;
  return {
    city,
    district,
    country: a.country || null,
  };
}

const WMO: Record<number, { label: string; icon: string }> = {
  0:  { label: "Cerah",              icon: "☀️" },
  1:  { label: "Sebagian Cerah",     icon: "🌤️" },
  2:  { label: "Berawan Sebagian",   icon: "⛅" },
  3:  { label: "Mendung",            icon: "☁️" },
  45: { label: "Berkabut",           icon: "🌫️" },
  48: { label: "Kabut Beku",         icon: "🌫️" },
  51: { label: "Gerimis Ringan",     icon: "🌦️" },
  53: { label: "Gerimis",            icon: "🌦️" },
  55: { label: "Gerimis Lebat",      icon: "🌧️" },
  61: { label: "Hujan Ringan",       icon: "🌧️" },
  63: { label: "Hujan Sedang",       icon: "🌧️" },
  65: { label: "Hujan Lebat",        icon: "🌧️" },
  71: { label: "Salju Ringan",       icon: "🌨️" },
  73: { label: "Salju",              icon: "❄️" },
  75: { label: "Salju Lebat",        icon: "❄️" },
  80: { label: "Hujan Lokal",        icon: "🌦️" },
  81: { label: "Hujan Deras Lokal",  icon: "🌧️" },
  82: { label: "Hujan Sangat Lebat", icon: "⛈️" },
  95: { label: "Badai Petir",        icon: "⛈️" },
  96: { label: "Badai + Hujan Es",   icon: "⛈️" },
  99: { label: "Badai + Hujan Es",   icon: "⛈️" },
};

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const lat = parseFloat(searchParams.get("lat") ?? "");
  const lon = parseFloat(searchParams.get("lon") ?? "");

  if (isNaN(lat) || isNaN(lon))
    return NextResponse.json({ error: "Koordinat tidak valid" }, { status: 400 });

  try {
    const [weatherRes, location] = await Promise.all([
      fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
        `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure,uv_index` +
        `&hourly=temperature_2m,precipitation_probability,weather_code` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,sunrise,sunset` +
        `&timezone=Asia%2FJakarta&forecast_days=7`
      ),
      reverseGeocode(lat, lon),
    ]);

    const w = await weatherRes.json();
    const cur = w.current;
    const wmo = WMO[cur.weather_code] ?? { label: "—", icon: "🌡️" };

    const now = new Date();
    const hourly = w.hourly.time
      .map((t: string, i: number) => ({
        time: t,
        temp: w.hourly.temperature_2m[i],
        rain: w.hourly.precipitation_probability[i],
        code: w.hourly.weather_code[i],
        icon: (WMO[w.hourly.weather_code[i]] ?? { icon: "🌡️" }).icon,
      }))
      .filter((h: { time: string }) => new Date(h.time) >= now)
      .slice(0, 24);

    const daily = w.daily.time.map((t: string, i: number) => ({
      date: t,
      max: w.daily.temperature_2m_max[i],
      min: w.daily.temperature_2m_min[i],
      rain: w.daily.precipitation_sum[i],
      sunrise: w.daily.sunrise[i],
      sunset: w.daily.sunset[i],
      icon: (WMO[w.daily.weather_code[i]] ?? { icon: "🌡️" }).icon,
      label: (WMO[w.daily.weather_code[i]] ?? { label: "—" }).label,
    }));

    return NextResponse.json({
      location,
      current: {
        temp: cur.temperature_2m,
        feelsLike: cur.apparent_temperature,
        humidity: cur.relative_humidity_2m,
        wind: cur.wind_speed_10m,
        windDir: cur.wind_direction_10m,
        pressure: cur.surface_pressure,
        uvIndex: cur.uv_index,
        icon: wmo.icon,
        label: wmo.label,
        code: cur.weather_code,
      },
      hourly,
      daily,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal ambil data cuaca";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
