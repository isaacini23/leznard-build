/** @type {import('next').NextConfig} */
const nextConfig = {
  // Preserve Django REST Framework's trailing-slash routes when requests pass
  // through the Next.js rewrite proxy. Without this, Next may normalize
  // /api/v1/login/ to /api/v1/login before Django receives the POST.
  skipTrailingSlashRedirect: true,
  async rewrites() {
    const backend = (process.env.LEZNARD_BACKEND_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
    return [{ source: '/api/v1/:path*', destination: `${backend}/api/v1/:path*` }];
  }
};

export default nextConfig;
