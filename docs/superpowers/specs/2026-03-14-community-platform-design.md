# Globi Community Platform — Design Spec

## Overview

A community platform at `globi.world/community` where users create, share, discover, like, search, embed, and remix interactive globe scenes built with `<globi-viewer>`.

## Architecture

- **Frontend:** Vite + React SPA, built to static files, deployed to cyon (`/public_html/globi.world/community/`)
- **Backend:** PocketBase (Go binary) running on cyon via pm2, listening on `127.0.0.1:8090`
- **Proxy:** `.htaccess` in `/community/` rewrites `api/*` and `_/*` to PocketBase
- **Globe viewer:** `<globi-viewer>` web component loaded from CDN, wrapped in a React component
- **Auth:** Passwordless magic links (PocketBase OTP via email)
- **Repo:** Separate `globi-community/` directory, excluded from main Globi repo via `.gitignore`, will become its own sub-repository

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend framework | React (via Vite) |
| Routing | React Router |
| Backend / API | PocketBase (SQLite, REST API) |
| Auth | PocketBase OTP (magic link email) |
| Styling | CSS Modules + shared CSS variables from globi.world |
| Globe rendering | `<globi-viewer>` web component (no deps) |
| Backend SDK | PocketBase JS SDK (~40KB) |
| Hosting | cyon.ch shared hosting (static files + pm2 process) |

## Data Model

### users (PocketBase built-in auth collection)

| Field | Type | Notes |
|---|---|---|
| id | auto | PocketBase ID |
| email | email | Login identifier |
| username | text | Unique handle |
| avatar | file | Profile image |
| displayName | text | Shown publicly |
| bio | text | Optional short bio |

### scenes

| Field | Type | Notes |
|---|---|---|
| id | auto | PocketBase ID |
| author | relation → users | Creator |
| title | text | Required |
| description | text | Optional |
| sceneJson | json | The globe scene data (max 2MB, enforced via PocketBase validation rule) |
| thumbnail | file | Auto-generated or uploaded |
| planet | text | Auto-extracted from sceneJson (earth, mars, moon, etc.) |
| category | select | Education, Journalism, Art, Science, History, Geography, Other |
| tags | json | String array, free-form |
| license | select | CC-BY-4.0, CC-BY-SA, CC0, All-Rights-Reserved (default: CC-BY-4.0) |
| visibility | select | public, unlisted, private |
| featured | bool | Admin-only, used for hero section |
| viewCount | number | Incremented once per user per session (sessionStorage dedup) |
| likeCount | number | Denormalized, updated via hook |
| remixCount | number | Denormalized, count of scenes where remixOf = this scene |
| remixOf | relation → scenes | Nullable, links to parent scene |
| sourceFormat | text | json, geojson, globi |
| created | auto | Timestamp |
| updated | auto | Timestamp |

### likes

| Field | Type | Notes |
|---|---|---|
| id | auto | PocketBase ID |
| user | relation → users | Who liked |
| scene | relation → scenes | What was liked |

Unique index on (user, scene) to prevent duplicates.

## Pages & Routes

| Route | Page | Auth Required |
|---|---|---|
| `/community/` | Gallery — featured hero (3 admin-curated) + filterable grid | No |
| `/community/globe/:id` | Detail — centered viewer, metadata, actions, similar globes | No |
| `/community/globe/:id/embed` | Embed — bare `<globi-viewer>` for iframes | No |
| `/community/globe/:id/remix` | Remix — copies scene, opens Create pre-filled | Yes |
| `/community/create` | Create — title, desc, category, tags, license, visibility, scene input | Yes |
| `/community/globe/:id/edit` | Edit — same as Create, pre-filled, author-only | Yes |
| `/community/search?q=...` | Search — full-text results as grid | No |
| `/community/user/:username` | Profile — user info + their published globes | No |
| `/community/login` | Login — email input → magic link | No |

## Page Layouts

### Gallery (home)

1. **Nav bar** — Logo + "Community", search input, "+ Create" button, user avatar or login link
2. **Featured hero** — 3 manually curated globes (`featured: true`). Large left card + 2 stacked right cards. No section title.
3. **Filter chips** — All, Popular, Recent, by planet, by category
4. **Grid** — responsive card grid (1/2/3/4 columns by breakpoint), paginated (24 per page)
5. **Empty state** — when no scenes exist, show a welcome message with a prominent "+ Create your first globe" CTA

### Detail (single globe)

Centered column layout (max-width ~900px):

1. **`<globi-viewer>`** — full-width, interactive
2. **Title** — large heading
3. **Meta row** — author link, like count, view count, date
4. **Action buttons** — Like, Share, Embed, Remix
5. **Description** — expandable text block
6. **Tags** — clickable tag chips → search
7. **License badge**
8. **"Similar Globes"** heading + grid of 6 cards

### Profile

Centered column layout (max-width ~900px):

1. **Avatar + display name** — large avatar, display name, username handle
2. **Bio** — short text
3. **Stats** — total scenes, total likes received
4. **Edit profile button** — visible only to the profile owner, inline editing of displayName, bio, avatar
5. **Globe grid** — all public scenes by this user, same GlobeCard component
6. **Empty state** — "No globes yet" with link to create

### Search

1. **Nav bar** — same as gallery, search input pre-filled with query
2. **Filter chips** — by planet, by category (same as gallery)
3. **Results grid** — same GlobeCard grid, paginated (24 per page)
4. **Empty state** — "No results for [query]" with suggestion to browse all

### Create / Edit

Form layout:

1. **Scene input** — tabbed: "Paste JSON" textarea | "Upload File" (.globi, .geojson, .json) dropzone
2. **Live preview** — `<globi-viewer>` rendering the input
3. **Title** — text input (required)
4. **Description** — textarea
5. **Planet** — auto-detected from scene, editable dropdown
6. **Category** — dropdown select
7. **Tags** — free-form tag input (comma-separated or chips)
8. **License** — dropdown select
9. **Visibility** — radio: public / unlisted / private
10. **Thumbnail** — auto-generated preview + override upload
11. **Publish button**

## Key Interactions

### Authentication (magic link)

1. User enters email on login page
2. PocketBase sends OTP code to email
3. User enters code → receives auth token (localStorage)
4. First login auto-creates user → redirected to profile page with inline prompt to set username and display name
5. Token refreshed automatically by PocketBase SDK
6. When unauthenticated user clicks "Remix" or "+ Create", redirect to `/community/login?redirect=<original_url>`, return to intended page after auth

### Like / Unlike

1. Click heart → POST to likes collection
2. PocketBase hook increments likeCount on scene
3. Unlike → DELETE like record, decrement count
4. Heart filled/unfilled based on current user's like status

### Remix

1. Click "Remix" → deep-copy sceneJson
2. Navigate to `/community/create` with pre-filled data
3. `remixOf` set to original scene ID
4. Title pre-filled as "Remix of [Original Title]"
5. Original detail page shows remix count

### Embed Code

```html
<iframe src="https://globi.world/community/globe/SCENE_ID/embed"
        width="600" height="400" frameborder="0"></iframe>
```

Embed page renders bare `<globi-viewer>` full-screen with no UI chrome. The embed route sets `X-Frame-Options: ALLOWALL` and no `Content-Security-Policy frame-ancestors` restriction, so third-party sites can embed it. Configured via a meta tag in the Embed page (since we can't set server headers on cyon shared hosting).

### Search Behavior

- PocketBase filter/search on title, description, tags
- Client-side debounced input (300ms)
- Results rendered with same GlobeCard component

### Similar Projects (client-side multi-query, weighted + randomized)

Implemented as multiple PocketBase queries on the client, merged and ranked:

1. Query scenes sharing any tag with current scene (PocketBase filter: `tags ~ "tagValue"`) → score +3 per matching tag
2. Query scenes with same planet → score +2
3. Query scenes with same category → score +1
4. Merge results, exclude current scene and duplicates
5. Shuffle results within each score tier (not strict ranking)
6. Return top 6

### Thumbnail Auto-generation

- On create/edit, render `<globi-viewer>` in a hidden container
- The `<globi-viewer>` component initializes its Three.js renderer with `preserveDrawingBuffer: true`
- Wait for the component's `scene-loaded` event (fired when textures and geometry are ready)
- Capture the WebGL canvas via `canvas.toDataURL('image/png')`
- Upload as thumbnail file to PocketBase
- User can override with manual upload
- Fallback: if auto-capture fails, show a placeholder and prompt for manual upload

## Visual Design

Inherits globi.world's existing design tokens:

| Token | Value |
|---|---|
| `--bg` | `#f8f6f1` (warm off-white) |
| `--text` | `#2c2a25` (dark brown) |
| `--accent` | `#3b5998` (blue) |
| `--border` | `#e5e0d8` (warm gray) |
| `--font-heading` | Sora |
| `--font-body` | System font stack |
| `--radius` | 6px |
| `--max-w` | 1120px |

- CSS Modules for scoped component styles
- Mobile-first responsive design
- Globe card: 16:10 thumbnail, rounded corners, hover shadow, planet badge, like count + author footer

## Project Structure

```
globi-community/
├── package.json
├── vite.config.js
├── index.html
├── src/
│   ├── main.jsx
│   ├── theme.css
│   ├── api/
│   │   └── pb.js
│   ├── components/
│   │   ├── NavBar.jsx
│   │   ├── GlobeCard.jsx
│   │   ├── GlobiViewer.jsx
│   │   ├── LikeButton.jsx
│   │   ├── EmbedDialog.jsx
│   │   ├── ShareDialog.jsx
│   │   ├── SceneInput.jsx
│   │   └── TagInput.jsx
│   ├── pages/
│   │   ├── Gallery.jsx
│   │   ├── Detail.jsx
│   │   ├── Create.jsx
│   │   ├── Search.jsx
│   │   ├── Profile.jsx
│   │   ├── Login.jsx
│   │   └── Embed.jsx
│   └── hooks/
│       ├── useAuth.js
│       ├── useScene.js
│       └── useLike.js
├── public/
└── deploy.sh
```

## Deployment

1. `npm run build` → static `dist/` output
2. `deploy.sh` uploads `dist/*` to cyon via rsync/scp to `/public_html/globi.world/community/`
3. `.htaccess` handles API proxy and SPA fallback (already verified working on cyon's LiteSpeed server with `RewriteRule [P]` flag)
4. PocketBase runs via pm2 (`globi-pb`) on `127.0.0.1:8090`

## Infrastructure (already set up)

- PocketBase v0.36.6 installed at `/home/salach/globi/pocketbase`
- Running via pm2 as `globi-pb`
- Admin dashboard: `https://globi.world/community/_/`
- API endpoint: `https://globi.world/community/api/`
- Superuser: `admin@globi.world` (change default password before launch via admin dashboard)

## Abuse Prevention (MVP)

- PocketBase built-in rate limiting on auth endpoints
- Scene creation rate-limited to 10 per hour per user (PocketBase API rule)
- Admin can delete any scene or ban a user via the PocketBase admin dashboard (`/_/`)
- No automated content moderation for MVP — manual review via admin panel

## Out of Scope (future)

- Comments
- Notifications
- User following
- Editor/Studio direct integration (will be added when studio is ready)
- SEO prerendering
- Real-time collaboration
- Automated content moderation
