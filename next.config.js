/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  // The tests build into their own folder, so they never disturb `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // One worker for test builds: the emulators need the memory.
  ...(process.env.NEXT_DIST_DIR ? { experimental: { cpus: 1 } } : {}),
}

module.exports = nextConfig


