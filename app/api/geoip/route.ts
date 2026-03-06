import { NextRequest, NextResponse } from "next/server";

// ip-api.com - gratis, tanpa API key, akurat sampai kota
export async function GET(req: NextRequest) {
  // Get real IP from headers (works behind proxy/vercel)
  const forwarded = req.headers.get("x-forwarded-for");
  const ip = forwarded ? forwarded.split(",")[0].trim() : null;

  try {
    const url = ip
      ? `http://ip-api.com/json/${ip}?fields=lat,lon,city,regionName,country,status,message`
      : `http://ip-api.com/json/?fields=lat,lon,city,regionName,country,status,message`;

    const res = await fetch(url, { next: { revalidate: 300 } });
    const data = await res.json();

    if (data.status !== "success") {
      throw new Error(data.message || "IP geolocation gagal");
    }

    return NextResponse.json({
      lat: data.lat,
      lon: data.lon,
      city: data.city,
      region: data.regionName,
      country: data.country,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal deteksi lokasi";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
