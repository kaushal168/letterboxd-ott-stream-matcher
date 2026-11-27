import { NextResponse } from "next/server";
import { searchTmdbMultiple } from "@/lib/tmdb";
import { normalizeRegion } from "@/lib/constants";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("query");
  const region = normalizeRegion(searchParams.get("region"));

  try {
    if (!query || !query.trim()) {
      return NextResponse.json({ error: "Missing search query" }, { status: 400 });
    }

    const trimmed = query.trim();
    const yearMatch = trimmed.match(/\b(19|20)\d{2}\b/);
    const candidateTitle = yearMatch ? trimmed.replace(/\b(19|20)\d{2}\b/, "").trim() : trimmed;
    const title = candidateTitle || trimmed;
    const year = candidateTitle && yearMatch ? parseInt(yearMatch[0], 10) : undefined;

    const movies = await searchTmdbMultiple(title, year, region, 6);

    return NextResponse.json({ movies });
  } catch (error: unknown) {
    console.error("Search error:", error);
    return NextResponse.json({ error: "Failed to search for movie" }, { status: 500 });
  }
}
