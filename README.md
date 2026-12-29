# GBA Network | Production Migration

This is the standalone Next.js version of the current GBA interface. The original ChatGPT-hosted Site remains unchanged. The standalone archive starts with no fabricated records.

## Local setup

1. Create a Supabase project and apply the SQL files in `supabase/migrations/` in numerical order using its SQL editor or migration tooling.
2. Copy `.env.example` to `.env.local` and fill the server-only variables. Never commit keys.
3. Run `npm ci`, then `npm run dev`.
4. Provision the single administrator from a trusted terminal with the server variables present: `npm run provision-admin`. Store the generated password securely. No public enrollment route exists.

The app uses Supabase Auth for password verification and a server-stored, hashed opaque session. Usernames map to internal alias emails; personal email and phone are not collected and email recovery is not configured. Admin rights are determined by the one-row database table, not the interface.

## Deployment

Connect this repository to a Vercel project and set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and APP_ORIGIN (the exact HTTPS production origin) in its private environment configuration. Use the standard Next.js build. Verify signup, sign-in, session logout, admin-only report mutations, and submission review before launch. Keep the site private during testing. Use the temporary Vercel domain until the custom domain is purchased and configured, then update APP_ORIGIN.

## Scope

Public-interest organizational and institutional reporting, published reports/drafts and moderated evidence submissions; private personal addresses, personal workplace locations, contact details and identifying information about minors are prohibited. The editorial workspace supports document formatting, source references, organizational folders and network categories, a standalone unlabelled map pin layer, announcement publishing, member moderation, and a redaction review queue. Media is referenced through public source URLs; arbitrary file uploads are not enabled. The original instrumental soundtrack is bundled as a crossfaded Web Audio loop, with volume controls and a brief non-musical hover sound. Browser autoplay restrictions still apply. Existing hosted database contents are not automatically migrated.

## Map editor

The map is independent of reports. Open Admin Console > Map, select Add Pin, zoom in, click a non-sensitive incident location, and save. Select an existing pin to move or delete it. Coordinates are stored independently without names, addresses, article links, or visitor-identifying data. Earlier venue and incident mapping tables remain intact but are not connected to the public map.

## Annotations and media
Admin Console > Map: add or select a marker, enter the public incident label and annotation, optionally link a report, confirm editorial standards, and save. Visitors hover or search the index and can open a linked published report. A report-linked marker is not public until its report is published.
Admin Console > Library: upload approved photos or videos (maximum 50 MB), publish to Gallery independently, or select ready uploads under Embedded Attachments in the report editor. Published reports embed attachments; unpublished reports and unpublished standalone media remain private. Media URLs are short-lived signed redirects.
Fresh navigations start at the dashboard and run the boot transition; audio retains the user's volume preference and honors browser autoplay limitations.

## Connected archive
Admin Console > Folders: create nested organization, public professional record, or topic folders. Public professional record folders require public-source context. Connections > Directory Links adds report, gallery and (organization-level) incident map links. Connections > Network Connections creates source-backed relationships between a network, folders, reports and gallery media; the public graph includes only public records.
Gallery and Library are separate admin tabs. Report editor supports direct attachment upload without adding to Library; Gallery supports its own direct uploads. Audio files (MP3, WAV, OGG, M4A/WebM audio) are supported up to 50 MB. Reports may be pinned. Public updates are polled on the existing 20-second interval with local unread tracking.
The startup sequence now waits for Enter Archive, pulsing after load. Audio attempts playback on mount and starts on a visitor gesture if autoplay is denied.
Coordinates work without an external provider. Optional MapTiler public-venue lookup requires a restricted MAPTILER_SERVER_KEY; optional satellite tiles require a domain-restricted NEXT_PUBLIC_MAPTILER_TILE_KEY. No keys or paid providers are configured automatically.
