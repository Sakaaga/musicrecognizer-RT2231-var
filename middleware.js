/**
 * Vercel Edge Middleware — Markdown for Agents
 *
 * Accept: text/markdown を含むリクエストに対して
 * アプリの Markdown 概要を返す。ブラウザは通常の HTML を受け取る。
 *
 * https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/
 */

export const config = {
  matcher: ['/', '/index.html'],
}

const MARKDOWN = `# Trackora — Music Recognition Tool

> Identify any song instantly from an audio file or microphone recording.

## Overview

Trackora is a browser-based music recognition web app that runs entirely on
Vercel (frontend) + Cloudflare Workers (API proxy) + Cloudflare D1
(SQLite, cloud sync). No paid plans required.

## How It Works

1. Drop an audio/video file or record with your microphone
2. The audio is preprocessed in-browser (trim → mono → 16 kHz → WAV)
3. ACRCloud fingerprints the audio and returns up to 5 ranked candidates
4. MusicBrainz, iTunes, Wikipedia, Spotify and YouTube are queried in parallel
5. Results are displayed with album art, confidence scores, streaming links and
   an embedded YouTube player

## Key Features

- **Music recognition** via ACRCloud with confidence scores and multiple candidates
- **Rich metadata** from MusicBrainz (ISRC, genres, works, composers, ratings)
- **YouTube MV** embedded (auto-skips embed-blocked videos)
- **Spotify embed** player + playlist add (OAuth)
- **iTunes 30-second preview** + Apple Music direct link
- **Wikipedia** artist summary (Japanese preferred, English fallback)
- **Recognition history** stored in IndexedDB + Cloudflare D1 cloud sync
- **Global ranking** (all-time / monthly) across all anonymous users
- **Offline support** via Service Worker (Cache First strategy)
- **Comparison table** for up to 5 tracks side-by-side
- **Share card** image generation (Canvas, no external libraries)
- **Dark mode**, keyboard shortcuts, stats dashboard
- **AI agent discovery**: ARD manifest (\`/.well-known/ai-catalog.json\`), WebMCP tools, DNS-AID records
- **Consent management**: CookieYes via GTM, cookie policy (ja/en)

## API Endpoints (Cloudflare Worker)

| Method | Path | Description |
|--------|------|-------------|
| POST | \`/\` | Music recognition (ACRCloud) |
| POST | \`/musicbrainz\` | Recording metadata |
| POST | \`/itunes\` | Artwork + preview URL |
| POST | \`/youtube\` | MV / lyrics search (top 10) |
| POST | \`/wikipedia\` | Artist summary |
| POST | \`/spotify\` | Track details |
| GET  | \`/spotify/auth\` | OAuth authorization URL |
| POST | \`/spotify/callback\` | Token exchange |
| POST | \`/spotify/playlist\` | List tracks in the playlist |
| POST | \`/spotify/playlist/add\` | Add to playlist |
| POST | \`/cloud/sync\` | Save recognition to D1 |
| POST | \`/cloud/history\` | Fetch user history |
| GET  | \`/cloud/ranking\` | Global ranking |
| POST | \`/cloud/ranking/user\` | User TOP 10 |

## Tech Stack

- **Frontend**: Vanilla JS + CSS (no UI frameworks), Canvas for charts/visualizer/share card
- **Backend**: Cloudflare Workers (ES modules)
- **Database**: Cloudflare D1 (SQLite) for cloud sync
- **Local storage**: IndexedDB
- **Hosting**: Vercel (static) + Cloudflare Workers (API)

## Links

- **App**: https://trackora.sakaaga.cc/
- **Cookie Policy**: https://trackora.sakaaga.cc/cookie-policy.html
- **Source**: https://github.com/Sakaaga/musicrecognizer-RT2231-var
- **API**: https://acrcloud.shirokuma0822.workers.dev/
- **MCP Server Card**: https://trackora.sakaaga.cc/.well-known/mcp/server-card.json
- **API Catalog**: https://trackora.sakaaga.cc/.well-known/api-catalog
- **AI Catalog (ARD)**: https://trackora.sakaaga.cc/.well-known/ai-catalog.json
`;

export default function middleware(request) {
  const accept = request.headers.get('accept') || '';
  if (!accept.includes('text/markdown')) return;   // pass through to static file

  const tokens = Math.ceil(MARKDOWN.length / 4);   // rough estimate

  return new Response(MARKDOWN, {
    status: 200,
    headers: {
      'Content-Type':    'text/markdown; charset=utf-8',
      'Vary':            'Accept',
      'x-markdown-tokens': String(tokens),
      'Cache-Control':   'public, max-age=3600',
    },
  });
}
