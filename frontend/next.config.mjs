/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep Django REST Framework's trailing-slash routes intact through the
  // Next.js rewrite proxy. The wildcard capture can omit the final slash,
  // so append it explicitly in the backend destination.
  skipTrailingSlashRedirect: true,
  async rewrites() {
    const backend = (process.env.LEZNARD_BACKEND_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
    return [{ source: '/api/v1/:path*', destination: `${backend}/api/v1/:path*/` }];
  }
};

export default nextConfig;
