import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: `${base}/`,
    name: "2027 | My Year of Growth",
    short_name: "2027",
    start_url: `${base}/`,
    scope: `${base}/`,
    display: "standalone",
    background_color: "#1b1023",
    theme_color: "#1b1023",
    icons: [
      { src: `${base}/icon-192.png`, sizes: "192x192", type: "image/png" },
      { src: `${base}/icon-512.png`, sizes: "512x512", type: "image/png" },
      { src: `${base}/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
