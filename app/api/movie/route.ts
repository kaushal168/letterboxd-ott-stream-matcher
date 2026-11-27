import { NextResponse } from "next/server";
import { getMovieDetails } from "@/lib/tmdb";
import { normalizeRegion } from "@/lib/constants";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const tmdbIdRaw = searchParams.get("tmdbId");
  const region = normalizeRegion(searchParams.get("region"));

  try {
    const tmdbId = tmdbIdRaw ? Number(tmdbIdRaw) : NaN;
    if (!Number.isInteger(tmdbId) || tmdbId === 0) {
      return NextResponse.json({ error: "Invalid tmdbId" }, { status: 400 });
    }

    const details = await getMovieDetails(tmdbId, region);
    if (!details) {
      return NextResponse.json({ error: "Movie not found" }, { status: 404 });
    }

    return NextResponse.json({ movie: details });
  } catch (error: unknown) {
    console.error("Movie detail error:", error);
    return NextResponse.json({ error: "Failed to load movie details" }, { status: 500 });
  }
}
