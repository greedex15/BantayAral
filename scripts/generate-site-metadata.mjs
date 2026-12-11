import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const outputDirectory = resolve('dist');
const configuredUrl = process.env.PUBLIC_SITE_URL?.trim();
const vercelUrl = process.env.VERCEL_URL?.trim();
const siteUrl = configuredUrl || (vercelUrl ? `https://${vercelUrl}` : '');
let origin = '';

if (siteUrl) {
  const parsed = new URL(siteUrl);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
    throw new Error('PUBLIC_SITE_URL must be an HTTPS origin without a path, query, or credentials.');
  }
  origin = parsed.origin;
}

await mkdir(outputDirectory, { recursive: true });
const isProduction = !process.env.VERCEL_ENV || process.env.VERCEL_ENV === 'production';
const robots = isProduction
  ? [
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/',
      'Disallow: /admin/',
      'Disallow: /student/',
      'Disallow: /students/',
      'Disallow: /grades/',
      'Disallow: /class-records/',
      'Disallow: /portal/',
      ...(origin ? [`Sitemap: ${origin}/sitemap.xml`] : []),
      '',
    ].join('\n')
  : 'User-agent: *\nDisallow: /\n';

await writeFile(resolve(outputDirectory, 'robots.txt'), robots);
const sitemap = origin
  ? `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${origin}/</loc></url></urlset>\n`
  : '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>\n';
await writeFile(resolve(outputDirectory, 'sitemap.xml'), sitemap);
