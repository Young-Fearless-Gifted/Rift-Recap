import path from 'node:path'
import type { NextConfig } from 'next'

// The page runs the bot's own queries from ../src, so both roots are the repo.
const repo = path.join(import.meta.dirname, '..')

const config: NextConfig = {
  turbopack: { root: repo },
  outputFileTracingRoot: repo,
  async headers() {
    return [
      {
        // The address is the key to a server's page: keep it out of search
        // engines and out of the Referer sent to the portrait CDN.
        source: '/s/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Cache-Control', value: 'private, no-store' },
        ],
      },
    ]
  },
}

export default config
