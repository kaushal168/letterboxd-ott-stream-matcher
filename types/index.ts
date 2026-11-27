export interface StreamingProvider {
  id: number;
  name: string;
  logoUrl: string;
}

export interface MovieItem {
  tmdbId: number;
  title: string;
  year?: number;
  posterUrl?: string | null;
  rating?: number;
  popularity?: number;
  providers?: {
    flatrate?: StreamingProvider[];
    rent?: StreamingProvider[];
    buy?: StreamingProvider[];
    link?: string;
  };
  language?: string;
  genres?: string[];
  overview?: string;
  letterboxdSlug?: string;
}

export interface MovieDetails extends MovieItem {
  runtime?: number | null;
  tagline?: string | null;
  releaseDate?: string | null;
  trailerKey?: string | null;
  imdbId?: string | null;
  backdropUrl?: string | null;
}