/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return [
      {
        source: "/2027",
        destination: "/2027/index.html",
      },
    ];
  },
};

export default nextConfig;
