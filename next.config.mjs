/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  images: {
    // Reduces Next.js Image Optimizer attack surface (AVIF/SVG advisories)
    unoptimized: true,
  },
};

export default nextConfig;
