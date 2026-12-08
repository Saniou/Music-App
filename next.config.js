/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Dev runs on 127.0.0.1 (Spotify rejects "localhost" redirects). Without this Next blocks the HMR
  // socket from that origin, and its client hard-reloads the page after too many failed reconnects.
  allowedDevOrigins: ['127.0.0.1'],
  images: {
    // Spotify's CDN already serves covers at 64/300/640px (picked via coverUrl). Next's optimizer
    // without `sharp` falls back to squoosh, which ignores CMYK/ICC profiles and washes covers out.
    unoptimized: true,
    remotePatterns: [
      { protocol: 'https', hostname: '**.scdn.co' },
      { protocol: 'https', hostname: '**.spotifycdn.com' },
      { protocol: 'https', hostname: '**.googleusercontent.com' }, // YouTube Music covers
      { protocol: 'https', hostname: 'i.ytimg.com' }, // YouTube video thumbnails (playlists, likes)
    ],
  },
};

module.exports = nextConfig;