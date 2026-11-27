import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: "https://cinefind-ott.vercel.app",
      changeFrequency: "weekly",
      priority: 1,
    },
  ];
}
