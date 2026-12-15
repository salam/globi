# Globi Community Platform Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a community platform at `globi.world/community` where users create, share, discover, like, search, embed, and remix interactive globe scenes.

**Architecture:** Vite + React SPA frontend talks to PocketBase backend (already running on cyon via pm2 at `127.0.0.1:8090`, proxied through `.htaccess`). Static build deployed to cyon. `<globi-viewer>` web component renders globe scenes.

**Tech Stack:** React 19, React Router 7, Vite 6, PocketBase JS SDK, CSS Modules, `<globi-viewer>` web component

**Spec:** `docs/superpowers/specs/2026-03-14-community-platform-design.md`

---

## Chunk 1: Project Scaffolding & PocketBase Setup

### Task 1: Scaffold Vite + React project

**Files:**
- Create: `globi-community/package.json`
- Create: `globi-community/vite.config.js`
- Create: `globi-community/index.html`
- Create: `globi-community/src/main.jsx`
- Create: `globi-community/src/theme.css`

- [ ] **Step 1: Create project directory and initialize**

```bash
mkdir -p globi-community && cd globi-community
npm init -y
npm install react react-dom react-router-dom pocketbase
npm install -D vite @vitejs/plugin-react
```

- [ ] **Step 2: Create vite.config.js**

```js
// globi-community/vite.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/community/',
  server: {
    proxy: {
      '/community/api': {
        target: 'https://globi.world',
        changeOrigin: true,
      },
    },
  },
});
```

- [ ] **Step 3: Create index.html**

```html
<!-- globi-community/index.html -->
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Globi Community</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700&display=swap" rel="stylesheet" />
</head>
<body>
  <div id="root"></div>
  <script src="https://globi.world/dist/globi.min.js"></script>
  <script type="module" src="/src/main.jsx"></script>
</body>
</html>
```

- [ ] **Step 4: Create theme.css with globi.world design tokens**

```css
/* globi-community/src/theme.css */
:root {
  --bg: #f8f6f1;
  --bg-warm: #f3efe7;
  --text: #2c2a25;
  --text-muted: #6b6860;
  --border: #e5e0d8;
  --accent: #3b5998;
  --accent-hover: #2d4373;
  --font-heading: 'Sora', sans-serif;
  --font-body: -apple-system, system-ui, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  --max-w: 1120px;
  --radius: 6px;
}

*, *::before, *::after {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html { font-size: 16px; }

body {
  font-family: var(--font-body);
  background: var(--bg);
  color: var(--text);
  line-height: 1.6;
  -webkit-font-smoothing: antialiased;
}

a { color: var(--accent); text-decoration: none; }
a:hover { color: var(--accent-hover); }
```

- [ ] **Step 5: Create main.jsx with router shell**

```jsx
// globi-community/src/main.jsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import './theme.css';

function App() {
  return (
    <BrowserRouter basename="/community">
      <Routes>
        <Route path="/" element={<div>Gallery coming soon</div>} />
      </Routes>
    </BrowserRouter>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

- [ ] **Step 6: Verify dev server starts**

```bash
cd globi-community && npx vite --open
```

Expected: Browser opens at `http://localhost:5173/community/` showing "Gallery coming soon".

- [ ] **Step 7: Create .gitignore for globi-community**

```gitignore
# globi-community/.gitignore
node_modules/
dist/
.DS_Store
```

- [ ] **Step 8: Commit**

```bash
cd globi-community && git init && git add -A && git commit -m "feat: scaffold Vite + React project with routing shell"
```

---

### Task 2: Set up PocketBase collections via migration

PocketBase JS migrations go in `pb_migrations/` inside the PocketBase data directory on the server. We'll create the migration locally, then upload it.

**Files:**
- Create: `globi-community/pb_migrations/001_create_scenes.js`
- Create: `globi-community/pb_migrations/002_create_likes.js`
- Create: `globi-community/pb_migrations/003_configure_users.js`
- Create: `globi-community/pb_hooks/likes_scenes_hooks.js`

- [ ] **Step 1: Create scenes collection migration**

```js
// globi-community/pb_migrations/001_create_scenes.js
migrate((app) => {
  const collection = new Collection({
    type: "base",
    name: "scenes",
    listRule: 'visibility = "public" || author = @request.auth.id',
    viewRule: 'visibility = "public" || visibility = "unlisted" || author = @request.auth.id',
    createRule: '@request.auth.id != ""',
    updateRule: 'author = @request.auth.id',
    deleteRule: 'author = @request.auth.id',
    fields: [
      { type: "relation", name: "author", required: true, options: { collectionId: "_pb_users_auth_", maxSelect: 1 } },
      { type: "text", name: "title", required: true, min: 1, max: 200 },
      { type: "text", name: "description", max: 5000 },
      { type: "json", name: "sceneJson", required: true, maxSize: 2097152 },
      { type: "file", name: "thumbnail", maxSelect: 1, maxSize: 5242880, mimeTypes: ["image/png", "image/jpeg", "image/webp"] },
      { type: "text", name: "planet", max: 50 },
      { type: "select", name: "category", values: ["Education", "Journalism", "Art", "Science", "History", "Geography", "Other"] },
      { type: "json", name: "tags" },
      { type: "select", name: "license", values: ["CC-BY-4.0", "CC-BY-SA", "CC0", "All-Rights-Reserved"] },
      { type: "select", name: "visibility", required: true, values: ["public", "unlisted", "private"] },
      { type: "bool", name: "featured" },
      { type: "number", name: "viewCount" },
      { type: "number", name: "likeCount" },
      { type: "number", name: "remixCount" },
      { type: "relation", name: "remixOf", options: { collectionId: "scenes", maxSelect: 1 } },
      { type: "text", name: "sourceFormat", max: 20 },
    ],
    indexes: [
      'CREATE INDEX idx_scenes_author ON scenes (author)',
      'CREATE INDEX idx_scenes_visibility ON scenes (visibility)',
      'CREATE INDEX idx_scenes_featured ON scenes (featured)',
      'CREATE INDEX idx_scenes_planet ON scenes (planet)',
      'CREATE INDEX idx_scenes_category ON scenes (category)',
      'CREATE INDEX idx_scenes_likeCount ON scenes (likeCount)',
      'CREATE INDEX idx_scenes_created ON scenes (created)',
    ],
  });
  app.save(collection);
}, (app) => {
  const collection = app.findCollectionByNameOrId("scenes");
  app.delete(collection);
});
```

- [ ] **Step 2: Create likes collection migration**

```js
// globi-community/pb_migrations/002_create_likes.js
migrate((app) => {
  const collection = new Collection({
    type: "base",
    name: "likes",
    listRule: "",
    viewRule: "",
    createRule: '@request.auth.id != "" && user = @request.auth.id',
    updateRule: null,
    deleteRule: 'user = @request.auth.id',
    fields: [
      { type: "relation", name: "user", required: true, options: { collectionId: "_pb_users_auth_", maxSelect: 1 } },
      { type: "relation", name: "scene", required: true, options: { collectionId: "scenes", maxSelect: 1 } },
    ],
    indexes: [
      'CREATE UNIQUE INDEX idx_likes_user_scene ON likes (user, scene)',
    ],
  });
  app.save(collection);
}, (app) => {
  const collection = app.findCollectionByNameOrId("likes");
  app.delete(collection);
});
```

- [ ] **Step 3: Create users configuration migration (enable OTP, add profile fields)**

```js
// globi-community/pb_migrations/003_configure_users.js
migrate((app) => {
  const collection = app.findCollectionByNameOrId("_pb_users_auth_");

  // Add custom profile fields
  collection.fields.add(
    { type: "text", name: "displayName", max: 100 },
    { type: "text", name: "bio", max: 500 }
  );

  // Enable OTP, disable password auth
  collection.otp = { enabled: true, duration: 300, length: 6 };
  collection.passwordAuth = { enabled: false };

  // Allow public viewing of profiles
  collection.listRule = "";
  collection.viewRule = "";
  collection.updateRule = "id = @request.auth.id";

  app.save(collection);
}, (app) => {
  // revert is complex — skip for now
});
```

- [ ] **Step 4: Create hooks for denormalized counters**

Note: Hooks go in `pb_hooks/` (loaded on every PocketBase start), NOT `pb_migrations/` (which run once).

```js
// globi-community/pb_hooks/likes_scenes_hooks.js

// Increment likeCount when a like is created
onRecordAfterCreateSuccess((e) => {
  const scene = app.findRecordById("scenes", e.record.get("scene"));
  scene.set("likeCount", (scene.getInt("likeCount") || 0) + 1);
  app.save(scene);
  e.next();
}, "likes");

// Decrement likeCount when a like is deleted
onRecordAfterDeleteSuccess((e) => {
  try {
    const scene = app.findRecordById("scenes", e.record.get("scene"));
    scene.set("likeCount", Math.max(0, (scene.getInt("likeCount") || 0) - 1));
    app.save(scene);
  } catch (err) {
    // scene might have been deleted too
  }
  e.next();
}, "likes");

// Increment remixCount when a remix scene is created
onRecordAfterCreateSuccess((e) => {
  const remixOfId = e.record.get("remixOf");
  if (remixOfId) {
    try {
      const parent = app.findRecordById("scenes", remixOfId);
      parent.set("remixCount", (parent.getInt("remixCount") || 0) + 1);
      app.save(parent);
    } catch (err) {
      // parent might not exist
    }
  }
  e.next();
}, "scenes");

// Decrement remixCount when a remix scene is deleted
onRecordAfterDeleteSuccess((e) => {
  const remixOfId = e.record.get("remixOf");
  if (remixOfId) {
    try {
      const parent = app.findRecordById("scenes", remixOfId);
      parent.set("remixCount", Math.max(0, (parent.getInt("remixCount") || 0) - 1));
      app.save(parent);
    } catch (err) {
      // parent might have been deleted
    }
  }
  e.next();
}, "scenes");
```

- [ ] **Step 5: Upload migrations to cyon and restart PocketBase**

```bash
# Upload migration files
scp globi-community/pb_migrations/*.js salach@s003.cyon.net:/home/salach/globi/pb_migrations/

# Upload hooks (separate directory — loaded on every PocketBase start)
scp globi-community/pb_hooks/*.js salach@s003.cyon.net:/home/salach/globi/pb_hooks/

# Restart PocketBase to apply migrations
ssh salach@s003.cyon.net "export PATH=\$HOME/.npm-global/bin:\$PATH && pm2 restart globi-pb"
```

Expected: PocketBase restarts, applies migrations, collections appear in admin dashboard at `https://globi.world/community/_/`.

- [ ] **Step 6: Verify collections exist via API**

```bash
curl -s https://globi.world/community/api/collections | python3 -m json.tool | grep '"name"'
```

Expected: Output includes `"name": "scenes"`, `"name": "likes"`, `"name": "users"`.

- [ ] **Step 7: Commit**

```bash
cd globi-community && git add pb_migrations/ pb_hooks/ && git commit -m "feat: add PocketBase migrations for scenes, likes, users and hooks"
```

---

### Task 3: PocketBase client module

**Files:**
- Create: `globi-community/src/api/pb.js`

- [ ] **Step 1: Create PocketBase client singleton**

```js
// globi-community/src/api/pb.js
import PocketBase from 'pocketbase';

const pb = new PocketBase('/community');

export default pb;
```

Note: The base URL `/community` works because `.htaccess` proxies `/community/api/*` to PocketBase. The SDK appends `/api/` automatically.

- [ ] **Step 2: Commit**

```bash
cd globi-community && git add src/api/pb.js && git commit -m "feat: add PocketBase client module"
```

---

## Chunk 2: Auth & Shared Components

### Task 4: Auth hook and context

**Files:**
- Create: `globi-community/src/hooks/useAuth.js`

- [ ] **Step 1: Create useAuth hook**

```js
// globi-community/src/hooks/useAuth.js
import { useState, useEffect, useCallback, createContext, useContext } from 'react';
import pb from '../api/pb.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(pb.authStore.record);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    // Listen for auth state changes
    const unsubscribe = pb.authStore.onChange((token, record) => {
      setUser(record);
    });
    return unsubscribe;
  }, []);

  const requestOTP = useCallback(async (email) => {
    const result = await pb.collection('users').requestOTP(email);
    return result.otpId;
  }, []);

  const loginWithOTP = useCallback(async (otpId, code) => {
    setIsLoading(true);
    try {
      const authData = await pb.collection('users').authWithOTP(otpId, code);
      return authData;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    pb.authStore.clear();
  }, []);

  const updateProfile = useCallback(async (data) => {
    if (!user) return;
    const updated = await pb.collection('users').update(user.id, data);
    return updated;
  }, [user]);

  const value = { user, isLoading, requestOTP, loginWithOTP, logout, updateProfile };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
```

- [ ] **Step 2: Wrap App in AuthProvider in main.jsx**

Update `globi-community/src/main.jsx`:

```jsx
// globi-community/src/main.jsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './hooks/useAuth.js';
import './theme.css';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename="/community">
        <Routes>
          <Route path="/" element={<div>Gallery coming soon</div>} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

- [ ] **Step 3: Commit**

```bash
cd globi-community && git add src/hooks/useAuth.js src/main.jsx && git commit -m "feat: add auth context with OTP login flow"
```

---

### Task 5: NavBar component

**Files:**
- Create: `globi-community/src/components/NavBar.jsx`
- Create: `globi-community/src/components/NavBar.module.css`

- [ ] **Step 1: Create NavBar.module.css**

```css
/* globi-community/src/components/NavBar.module.css */
.nav {
  position: sticky;
  top: 0;
  z-index: 100;
  background: rgba(248, 246, 241, 0.92);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border);
}

.inner {
  max-width: var(--max-w);
  margin: 0 auto;
  padding: 12px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.logo {
  font-family: var(--font-heading);
  font-weight: 700;
  font-size: 20px;
  color: var(--text);
  letter-spacing: -0.3px;
  text-decoration: none;
  white-space: nowrap;
}

.logo:hover { color: var(--text); }

.searchForm {
  flex: 1;
  max-width: 400px;
}

.searchInput {
  width: 100%;
  padding: 8px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  font-size: 14px;
  background: white;
  color: var(--text);
  outline: none;
}

.searchInput:focus { border-color: var(--accent); }

.actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.createBtn {
  padding: 8px 16px;
  background: var(--accent);
  color: white;
  border: none;
  border-radius: var(--radius);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
  white-space: nowrap;
}

.createBtn:hover { background: var(--accent-hover); color: white; }

.avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-muted);
  cursor: pointer;
  text-decoration: none;
}

.loginLink {
  font-size: 14px;
  font-weight: 500;
}
```

- [ ] **Step 2: Create NavBar.jsx**

```jsx
// globi-community/src/components/NavBar.jsx
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import styles from './NavBar.module.css';

export default function NavBar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  function handleSearch(e) {
    e.preventDefault();
    if (query.trim()) {
      navigate(`/search?q=${encodeURIComponent(query.trim())}`);
    }
  }

  const initial = user?.displayName?.[0] || user?.username?.[0] || user?.email?.[0] || '?';

  return (
    <nav className={styles.nav}>
      <div className={styles.inner}>
        <Link to="/" className={styles.logo}>Globi Community</Link>

        <form className={styles.searchForm} onSubmit={handleSearch}>
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Search globes..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>

        <div className={styles.actions}>
          <Link
            to={user ? '/create' : `/login?redirect=${encodeURIComponent('/create')}`}
            className={styles.createBtn}
          >
            + Create
          </Link>

          {user ? (
            <>
              <Link to={`/user/${user.username || user.id}`} className={styles.avatar}>
                {initial.toUpperCase()}
              </Link>
              <button onClick={logout} className={styles.loginLink} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                Log out
              </button>
            </>
          ) : (
            <Link to="/login" className={styles.loginLink}>Log in</Link>
          )}
        </div>
      </div>
    </nav>
  );
}
```

- [ ] **Step 3: Commit**

```bash
cd globi-community && git add src/components/NavBar.* && git commit -m "feat: add NavBar component with search and auth state"
```

---

### Task 6: GlobeCard component

**Files:**
- Create: `globi-community/src/components/GlobeCard.jsx`
- Create: `globi-community/src/components/GlobeCard.module.css`

- [ ] **Step 1: Create GlobeCard.module.css**

```css
/* globi-community/src/components/GlobeCard.module.css */
.card {
  border-radius: var(--radius);
  overflow: hidden;
  background: white;
  border: 1px solid var(--border);
  transition: box-shadow 0.2s, transform 0.2s;
  text-decoration: none;
  color: inherit;
  display: block;
}

.card:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
  transform: translateY(-2px);
}

.thumbnail {
  aspect-ratio: 16 / 10;
  background: linear-gradient(135deg, #1a3a5c, #2d6a4f);
  position: relative;
  overflow: hidden;
}

.thumbnail img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.planetBadge {
  position: absolute;
  top: 8px;
  left: 8px;
  background: rgba(0, 0, 0, 0.6);
  color: white;
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 10px;
  text-transform: capitalize;
}

.body {
  padding: 10px 12px;
}

.title {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.3;
  margin-bottom: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-muted);
}

.author { color: var(--accent); }
```

- [ ] **Step 2: Create GlobeCard.jsx**

```jsx
// globi-community/src/components/GlobeCard.jsx
import { Link } from 'react-router-dom';
import pb from '../api/pb.js';
import styles from './GlobeCard.module.css';

export default function GlobeCard({ scene }) {
  const thumbnailUrl = scene.thumbnail
    ? pb.files.getURL(scene, scene.thumbnail, { thumb: '400x250' })
    : null;

  return (
    <Link to={`/globe/${scene.id}`} className={styles.card}>
      <div className={styles.thumbnail}>
        {thumbnailUrl && <img src={thumbnailUrl} alt={scene.title} loading="lazy" />}
        {scene.planet && <span className={styles.planetBadge}>{scene.planet}</span>}
      </div>
      <div className={styles.body}>
        <div className={styles.title}>{scene.title}</div>
        <div className={styles.meta}>
          <span className={styles.author}>
            {scene.expand?.author?.displayName || scene.expand?.author?.username || 'Anonymous'}
          </span>
          <span>·</span>
          <span>♥ {scene.likeCount || 0}</span>
        </div>
      </div>
    </Link>
  );
}
```

- [ ] **Step 3: Commit**

```bash
cd globi-community && git add src/components/GlobeCard.* && git commit -m "feat: add GlobeCard thumbnail component"
```

---

### Task 7: GlobiViewer React wrapper

**Files:**
- Create: `globi-community/src/components/GlobiViewer.jsx`

- [ ] **Step 1: Create GlobiViewer.jsx**

The `<globi-viewer>` web component is loaded globally via the script tag in `index.html`. This React wrapper handles setting the scene JSON on the custom element.

```jsx
// globi-community/src/components/GlobiViewer.jsx
import { useRef, useEffect } from 'react';

export default function GlobiViewer({ sceneJson, style, className, onSceneLoaded }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !sceneJson) return;

    // Set scene data on the web component
    if (typeof el.loadScene === 'function') {
      el.loadScene(sceneJson);
    } else {
      // Fallback: set attribute if API not ready yet
      el.setAttribute('scene', JSON.stringify(sceneJson));
    }

    function handleLoaded() {
      onSceneLoaded?.(el);
    }

    el.addEventListener('scene-loaded', handleLoaded);
    return () => el.removeEventListener('scene-loaded', handleLoaded);
  }, [sceneJson, onSceneLoaded]);

  return <globi-viewer ref={ref} style={style} className={className} />;
}
```

- [ ] **Step 2: Commit**

```bash
cd globi-community && git add src/components/GlobiViewer.jsx && git commit -m "feat: add GlobiViewer React wrapper for web component"
```

---

## Chunk 3: Gallery & Login Pages

### Task 8: Gallery page

**Files:**
- Create: `globi-community/src/pages/Gallery.jsx`
- Create: `globi-community/src/pages/Gallery.module.css`

- [ ] **Step 1: Create Gallery.module.css**

```css
/* globi-community/src/pages/Gallery.module.css */
.container {
  max-width: var(--max-w);
  margin: 0 auto;
  padding: 24px;
}

.hero {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 12px;
  margin-bottom: 32px;
}

.heroMain { grid-row: span 2; }

.heroSide {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.filters {
  display: flex;
  gap: 8px;
  margin-bottom: 20px;
  flex-wrap: wrap;
}

.chip {
  padding: 6px 14px;
  border-radius: 20px;
  font-size: 13px;
  border: 1px solid var(--border);
  background: white;
  cursor: pointer;
  color: var(--text);
  transition: all 0.15s;
}

.chip:hover { border-color: var(--accent); }
.chipActive {
  background: var(--accent);
  color: white;
  border-color: var(--accent);
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
}

.pagination {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-top: 32px;
}

.pageBtn {
  padding: 8px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: white;
  cursor: pointer;
  font-size: 14px;
}

.pageBtn:hover { border-color: var(--accent); }
.pageBtn:disabled { opacity: 0.4; cursor: default; }

.empty {
  text-align: center;
  padding: 80px 24px;
}

.empty h2 {
  font-family: var(--font-heading);
  margin-bottom: 12px;
}

.emptyBtn {
  display: inline-block;
  margin-top: 16px;
  padding: 12px 24px;
  background: var(--accent);
  color: white;
  border-radius: var(--radius);
  font-weight: 600;
  text-decoration: none;
}

@media (max-width: 768px) {
  .hero { grid-template-columns: 1fr; }
  .heroMain { grid-row: auto; }
}
```

- [ ] **Step 2: Create Gallery.jsx**

```jsx
// globi-community/src/pages/Gallery.jsx
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import pb from '../api/pb.js';
import GlobeCard from '../components/GlobeCard.jsx';
import styles from './Gallery.module.css';

const PLANETS = ['earth', 'moon', 'mars', 'jupiter', 'saturn'];
const CATEGORIES = ['Education', 'Journalism', 'Art', 'Science', 'History', 'Geography'];
const PER_PAGE = 24;

export default function Gallery() {
  const [scenes, setScenes] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('-created');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadFeatured();
  }, []);

  useEffect(() => {
    loadScenes();
  }, [page, filter, sort]);

  async function loadFeatured() {
    try {
      const result = await pb.collection('scenes').getList(1, 3, {
        filter: 'featured = true && visibility = "public"',
        sort: '-created',
        expand: 'author',
      });
      setFeatured(result.items);
    } catch (err) {
      console.error('Failed to load featured:', err);
    }
  }

  async function loadScenes() {
    setLoading(true);
    try {
      let filterStr = 'visibility = "public"';

      if (filter === 'popular') {
        filterStr = 'visibility = "public"';
        // sort handled below
      } else if (PLANETS.includes(filter)) {
        filterStr += ` && planet = "${filter}"`;
      } else if (CATEGORIES.includes(filter)) {
        filterStr += ` && category = "${filter}"`;
      }

      const sortStr = filter === 'popular' ? '-likeCount' : sort;

      const result = await pb.collection('scenes').getList(page, PER_PAGE, {
        filter: filterStr,
        sort: sortStr,
        expand: 'author',
      });
      setScenes(result.items);
      setTotalPages(result.totalPages);
    } catch (err) {
      console.error('Failed to load scenes:', err);
    } finally {
      setLoading(false);
    }
  }

  function handleFilter(f) {
    setFilter(f);
    setPage(1);
    if (f === 'popular') setSort('-likeCount');
    else if (f === 'recent' || f === 'all') setSort('-created');
  }

  if (loading) return <div className={styles.container} style={{ textAlign: 'center', padding: '80px 24px', color: 'var(--text-muted)' }}>Loading...</div>;

  if (scenes.length === 0 && featured.length === 0 && page === 1) {
    return (
      <div className={styles.container}>
        <div className={styles.empty}>
          <h2>Welcome to Globi Community</h2>
          <p>No globes have been shared yet. Be the first!</p>
          <Link to="/create" className={styles.emptyBtn}>+ Create your first globe</Link>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      {featured.length > 0 && (
        <div className={styles.hero}>
          <div className={styles.heroMain}>
            <GlobeCard scene={featured[0]} />
          </div>
          <div className={styles.heroSide}>
            {featured.slice(1, 3).map((s) => (
              <GlobeCard key={s.id} scene={s} />
            ))}
          </div>
        </div>
      )}

      <div className={styles.filters}>
        {['all', 'popular', 'recent'].map((f) => (
          <button
            key={f}
            className={`${styles.chip} ${filter === f ? styles.chipActive : ''}`}
            onClick={() => handleFilter(f)}
          >
            {f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
        {PLANETS.map((p) => (
          <button
            key={p}
            className={`${styles.chip} ${filter === p ? styles.chipActive : ''}`}
            onClick={() => handleFilter(p)}
          >
            {p.charAt(0).toUpperCase() + p.slice(1)}
          </button>
        ))}
        {CATEGORIES.map((c) => (
          <button
            key={c}
            className={`${styles.chip} ${filter === c ? styles.chipActive : ''}`}
            onClick={() => handleFilter(c)}
          >
            {c}
          </button>
        ))}
      </div>

      <div className={styles.grid}>
        {scenes.map((s) => (
          <GlobeCard key={s.id} scene={s} />
        ))}
      </div>

      {totalPages > 1 && (
        <div className={styles.pagination}>
          <button className={styles.pageBtn} disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span style={{ padding: '8px', fontSize: '14px', color: 'var(--text-muted)' }}>
            {page} / {totalPages}
          </span>
          <button className={styles.pageBtn} disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Verify gallery renders in dev**

Note: Route wiring is deferred to Task 18 where the complete `main.jsx` with all routes is written in one step. For now, temporarily add the Gallery import and route to test, then Task 18 will write the final version.

```bash
cd globi-community && npx vite
```

Expected: Gallery page renders with empty state ("Welcome to Globi Community").

- [ ] **Step 4: Commit**

```bash
cd globi-community && git add src/pages/Gallery.* && git commit -m "feat: add Gallery page with featured hero, filters, pagination"
```

---

### Task 9: Login page

**Files:**
- Create: `globi-community/src/pages/Login.jsx`
- Create: `globi-community/src/pages/Login.module.css`

- [ ] **Step 1: Create Login.module.css**

```css
/* globi-community/src/pages/Login.module.css */
.container {
  max-width: 400px;
  margin: 80px auto;
  padding: 32px;
  background: white;
  border: 1px solid var(--border);
  border-radius: var(--radius);
}

.title {
  font-family: var(--font-heading);
  font-size: 24px;
  margin-bottom: 8px;
  text-align: center;
}

.subtitle {
  color: var(--text-muted);
  text-align: center;
  margin-bottom: 24px;
  font-size: 14px;
}

.field {
  margin-bottom: 16px;
}

.label {
  display: block;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 6px;
}

.input {
  width: 100%;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  font-size: 15px;
  outline: none;
}

.input:focus { border-color: var(--accent); }

.btn {
  width: 100%;
  padding: 12px;
  background: var(--accent);
  color: white;
  border: none;
  border-radius: var(--radius);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.btn:hover { background: var(--accent-hover); }
.btn:disabled { opacity: 0.6; cursor: not-allowed; }

.error {
  color: #c0392b;
  font-size: 13px;
  margin-top: 8px;
  text-align: center;
}

.info {
  color: var(--text-muted);
  font-size: 13px;
  margin-top: 12px;
  text-align: center;
}
```

- [ ] **Step 2: Create Login.jsx**

```jsx
// globi-community/src/pages/Login.jsx
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import styles from './Login.module.css';

export default function Login() {
  const { user, requestOTP, loginWithOTP } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/';

  const [email, setEmail] = useState('');
  const [otpId, setOtpId] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  // Already logged in — redirect
  if (user) {
    navigate(redirect, { replace: true });
    return null;
  }

  async function handleRequestOTP(e) {
    e.preventDefault();
    setError('');
    setSending(true);
    try {
      const id = await requestOTP(email);
      setOtpId(id);
    } catch (err) {
      setError('Failed to send code. Check your email address.');
    } finally {
      setSending(false);
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setSending(true);
    try {
      const authData = await loginWithOTP(otpId, code);
      // If new user (no username set), send to profile to set it
      if (!authData.record.username || authData.record.username.startsWith('users')) {
        navigate(`/user/${authData.record.id}`, { replace: true });
      } else {
        navigate(redirect, { replace: true });
      }
    } catch (err) {
      setError('Invalid or expired code. Try again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className={styles.container}>
      <h1 className={styles.title}>Log in</h1>
      <p className={styles.subtitle}>
        {otpId ? 'Enter the code sent to your email' : 'We\'ll send you a one-time code'}
      </p>

      {!otpId ? (
        <form onSubmit={handleRequestOTP}>
          <div className={styles.field}>
            <label className={styles.label}>Email</label>
            <input
              type="email"
              className={styles.input}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              autoFocus
            />
          </div>
          <button type="submit" className={styles.btn} disabled={sending}>
            {sending ? 'Sending...' : 'Send code'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleLogin}>
          <div className={styles.field}>
            <label className={styles.label}>Code</label>
            <input
              type="text"
              className={styles.input}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              maxLength={6}
              required
              autoFocus
            />
          </div>
          <button type="submit" className={styles.btn} disabled={sending}>
            {sending ? 'Verifying...' : 'Log in'}
          </button>
          <p className={styles.info}>
            Sent to {email}. <button type="button" onClick={() => setOtpId(null)} style={{ background: 'none', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontSize: 'inherit' }}>Use different email</button>
          </p>
        </form>
      )}

      {error && <p className={styles.error}>{error}</p>}
    </div>
  );
}
```

- [ ] **Step 3: Commit**

Note: Route wiring deferred to Task 18.

```bash
cd globi-community && git add src/pages/Login.* && git commit -m "feat: add Login page with OTP magic link flow"
```

---

## Chunk 4: Detail Page & Social Features

### Task 10: LikeButton and useLike hook

**Files:**
- Create: `globi-community/src/hooks/useLike.js`
- Create: `globi-community/src/components/LikeButton.jsx`
- Create: `globi-community/src/components/LikeButton.module.css`

- [ ] **Step 1: Create useLike hook**

```js
// globi-community/src/hooks/useLike.js
import { useState, useEffect, useCallback } from 'react';
import pb from '../api/pb.js';

export function useLike(sceneId) {
  const [liked, setLiked] = useState(false);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const userId = pb.authStore.record?.id;

  useEffect(() => {
    if (!sceneId) return;

    // Check if current user has liked this scene
    if (userId) {
      pb.collection('likes')
        .getFirstListItem(`user = "${userId}" && scene = "${sceneId}"`)
        .then(() => setLiked(true))
        .catch(() => setLiked(false));
    }
  }, [sceneId, userId]);

  const toggle = useCallback(async () => {
    if (!userId || loading) return;
    setLoading(true);

    try {
      if (liked) {
        const like = await pb.collection('likes')
          .getFirstListItem(`user = "${userId}" && scene = "${sceneId}"`);
        await pb.collection('likes').delete(like.id);
        setLiked(false);
        setCount((c) => Math.max(0, c - 1));
      } else {
        await pb.collection('likes').create({ user: userId, scene: sceneId });
        setLiked(true);
        setCount((c) => c + 1);
      }
    } catch (err) {
      console.error('Like toggle failed:', err);
    } finally {
      setLoading(false);
    }
  }, [liked, sceneId, userId, loading]);

  return { liked, count, setCount, toggle, loading };
}
```

- [ ] **Step 2: Create LikeButton styles and component**

```css
/* globi-community/src/components/LikeButton.module.css */
.btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: white;
  cursor: pointer;
  font-size: 14px;
  transition: all 0.15s;
}

.btn:hover { border-color: var(--accent); }
.liked { color: #e74c3c; border-color: #e74c3c; }
.liked:hover { border-color: #c0392b; }
```

```jsx
// globi-community/src/components/LikeButton.jsx
import styles from './LikeButton.module.css';

export default function LikeButton({ liked, count, onClick, disabled }) {
  return (
    <button
      className={`${styles.btn} ${liked ? styles.liked : ''}`}
      onClick={onClick}
      disabled={disabled}
    >
      {liked ? '♥' : '♡'} {count}
    </button>
  );
}
```

- [ ] **Step 3: Commit**

```bash
cd globi-community && git add src/hooks/useLike.js src/components/LikeButton.* && git commit -m "feat: add like/unlike hook and LikeButton component"
```

---

### Task 11: EmbedDialog and ShareDialog

**Files:**
- Create: `globi-community/src/components/EmbedDialog.jsx`
- Create: `globi-community/src/components/ShareDialog.jsx`
- Create: `globi-community/src/components/Dialog.module.css`

- [ ] **Step 1: Create shared dialog styles**

```css
/* globi-community/src/components/Dialog.module.css */
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 200;
}

.dialog {
  background: white;
  border-radius: var(--radius);
  padding: 24px;
  max-width: 500px;
  width: 90%;
  position: relative;
}

.close {
  position: absolute;
  top: 12px;
  right: 12px;
  background: none;
  border: none;
  font-size: 20px;
  cursor: pointer;
  color: var(--text-muted);
}

.title {
  font-family: var(--font-heading);
  font-size: 18px;
  margin-bottom: 12px;
}

.codeBlock {
  background: var(--bg-warm);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 12px;
  font-family: monospace;
  font-size: 13px;
  word-break: break-all;
  margin-bottom: 12px;
}

.copyBtn {
  padding: 8px 16px;
  background: var(--accent);
  color: white;
  border: none;
  border-radius: var(--radius);
  cursor: pointer;
  font-size: 13px;
}

.copyBtn:hover { background: var(--accent-hover); }
```

- [ ] **Step 2: Create EmbedDialog.jsx**

```jsx
// globi-community/src/components/EmbedDialog.jsx
import { useState } from 'react';
import styles from './Dialog.module.css';

export default function EmbedDialog({ sceneId, onClose }) {
  const [copied, setCopied] = useState(false);
  const embedCode = `<iframe src="https://globi.world/community/globe/${sceneId}/embed" width="600" height="400" frameborder="0"></iframe>`;

  function copy() {
    navigator.clipboard.writeText(embedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <button className={styles.close} onClick={onClose}>&times;</button>
        <h3 className={styles.title}>Embed this globe</h3>
        <div className={styles.codeBlock}>{embedCode}</div>
        <button className={styles.copyBtn} onClick={copy}>
          {copied ? 'Copied!' : 'Copy embed code'}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Create ShareDialog.jsx**

```jsx
// globi-community/src/components/ShareDialog.jsx
import { useState } from 'react';
import styles from './Dialog.module.css';

export default function ShareDialog({ sceneId, title, onClose }) {
  const [copied, setCopied] = useState(false);
  const url = `https://globi.world/community/globe/${sceneId}`;

  function copy() {
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <button className={styles.close} onClick={onClose}>&times;</button>
        <h3 className={styles.title}>Share this globe</h3>
        <div className={styles.codeBlock}>{url}</div>
        <button className={styles.copyBtn} onClick={copy}>
          {copied ? 'Copied!' : 'Copy link'}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Commit**

```bash
cd globi-community && git add src/components/EmbedDialog.jsx src/components/ShareDialog.jsx src/components/Dialog.module.css && git commit -m "feat: add Embed and Share dialogs"
```

---

### Task 12: Detail page

**Files:**
- Create: `globi-community/src/pages/Detail.jsx`
- Create: `globi-community/src/pages/Detail.module.css`
- Create: `globi-community/src/hooks/useScene.js`

- [ ] **Step 1: Create useScene hook**

```js
// globi-community/src/hooks/useScene.js
import { useState, useEffect } from 'react';
import pb from '../api/pb.js';

export function useScene(id) {
  const [scene, setScene] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    pb.collection('scenes')
      .getOne(id, { expand: 'author,remixOf' })
      .then((record) => {
        setScene(record);
        // Increment view count (once per session)
        const key = `viewed_${id}`;
        if (!sessionStorage.getItem(key)) {
          sessionStorage.setItem(key, '1');
          // Use fetch directly — PocketBase REST API supports field+ syntax but JS SDK doesn't
          fetch(`/community/api/collections/scenes/records/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 'viewCount+': 1 }),
          }).catch(() => {});
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  return { scene, loading, error };
}

export function useSimilar(scene) {
  const [similar, setSimilar] = useState([]);

  useEffect(() => {
    if (!scene) return;
    findSimilar(scene).then(setSimilar);
  }, [scene?.id]);

  return similar;
}

async function findSimilar(scene) {
  const seen = new Set([scene.id]);
  const scored = new Map();

  function add(items, score) {
    for (const item of items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      scored.set(item.id, { item, score: (scored.get(item.id)?.score || 0) + score });
    }
  }

  // By tags (+3 per matching tag)
  const tags = scene.tags || [];
  if (tags.length > 0) {
    const tagFilters = tags.slice(0, 5).map((t) => `tags ~ "${t}"`).join(' || ');
    try {
      const res = await pb.collection('scenes').getList(1, 20, {
        filter: `visibility = "public" && (${tagFilters})`,
        expand: 'author',
      });
      // Score by how many tags match
      for (const item of res.items) {
        const itemTags = item.tags || [];
        const overlap = tags.filter((t) => itemTags.includes(t)).length;
        add([item], overlap * 3);
      }
    } catch (err) { /* ignore */ }
  }

  // By planet (+2)
  if (scene.planet) {
    try {
      const res = await pb.collection('scenes').getList(1, 10, {
        filter: `visibility = "public" && planet = "${scene.planet}"`,
        expand: 'author',
      });
      add(res.items, 2);
    } catch (err) { /* ignore */ }
  }

  // By category (+1)
  if (scene.category) {
    try {
      const res = await pb.collection('scenes').getList(1, 10, {
        filter: `visibility = "public" && category = "${scene.category}"`,
        expand: 'author',
      });
      add(res.items, 1);
    } catch (err) { /* ignore */ }
  }

  // Group by score tier, shuffle within tier
  const entries = Array.from(scored.values());
  const tiers = {};
  for (const e of entries) {
    const tier = e.score;
    if (!tiers[tier]) tiers[tier] = [];
    tiers[tier].push(e.item);
  }

  const result = [];
  const sortedTiers = Object.keys(tiers).sort((a, b) => b - a);
  for (const tier of sortedTiers) {
    const items = tiers[tier];
    // Shuffle within tier
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    result.push(...items);
  }

  return result.slice(0, 6);
}
```

- [ ] **Step 2: Create Detail.module.css**

```css
/* globi-community/src/pages/Detail.module.css */
.container {
  max-width: 900px;
  margin: 0 auto;
  padding: 24px;
}

.viewer {
  width: 100%;
  height: 500px;
  border-radius: var(--radius);
  overflow: hidden;
  margin-bottom: 20px;
  border: 1px solid var(--border);
}

.title {
  font-family: var(--font-heading);
  font-size: 28px;
  font-weight: 700;
  margin-bottom: 8px;
}

.meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: var(--text-muted);
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.author { color: var(--accent); text-decoration: none; }
.author:hover { text-decoration: underline; }

.actions {
  display: flex;
  gap: 8px;
  margin-bottom: 20px;
  flex-wrap: wrap;
}

.actionBtn {
  padding: 8px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: white;
  cursor: pointer;
  font-size: 14px;
  text-decoration: none;
  color: var(--text);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.actionBtn:hover { border-color: var(--accent); color: var(--text); }

.description {
  background: var(--bg-warm);
  border-radius: var(--radius);
  padding: 16px;
  margin-bottom: 16px;
  font-size: 15px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}

.tag {
  padding: 4px 10px;
  background: var(--bg-warm);
  border-radius: 12px;
  font-size: 12px;
  color: var(--accent);
  text-decoration: none;
}

.tag:hover { background: var(--border); }

.license {
  font-size: 13px;
  color: var(--text-muted);
  margin-bottom: 32px;
}

.remixInfo {
  font-size: 13px;
  color: var(--text-muted);
  margin-bottom: 16px;
}

.similarTitle {
  font-family: var(--font-heading);
  font-size: 20px;
  margin-bottom: 16px;
}

.similarGrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 12px;
}

.loading, .error {
  text-align: center;
  padding: 80px 24px;
  color: var(--text-muted);
}

@media (max-width: 768px) {
  .viewer { height: 300px; }
}
```

- [ ] **Step 3: Create Detail.jsx**

```jsx
// globi-community/src/pages/Detail.jsx
import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useScene, useSimilar } from '../hooks/useScene.js';
import { useLike } from '../hooks/useLike.js';
import { useAuth } from '../hooks/useAuth.js';
import GlobiViewer from '../components/GlobiViewer.jsx';
import GlobeCard from '../components/GlobeCard.jsx';
import LikeButton from '../components/LikeButton.jsx';
import EmbedDialog from '../components/EmbedDialog.jsx';
import ShareDialog from '../components/ShareDialog.jsx';
import styles from './Detail.module.css';

export default function Detail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { scene, loading, error } = useScene(id);
  const { liked, count, setCount, toggle } = useLike(id);
  const similar = useSimilar(scene);
  const [showEmbed, setShowEmbed] = useState(false);
  const [showShare, setShowShare] = useState(false);

  // Sync like count from scene data (in useEffect, not during render)
  useEffect(() => {
    if (scene && scene.likeCount > 0) {
      setCount(scene.likeCount);
    }
  }, [scene?.id]);

  if (loading) return <div className={styles.loading}>Loading...</div>;
  if (error) return <div className={styles.error}>Globe not found</div>;
  if (!scene) return null;

  const author = scene.expand?.author;
  const isOwner = user?.id === scene.author;

  function handleLike() {
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(`/globe/${id}`)}`);
      return;
    }
    toggle();
  }

  function handleRemix() {
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(`/globe/${id}/remix`)}`);
      return;
    }
    navigate('/create', {
      state: {
        remixOf: scene.id,
        sceneJson: scene.sceneJson,
        title: `Remix of ${scene.title}`,
        description: scene.description,
        planet: scene.planet,
        category: scene.category,
        tags: scene.tags,
      },
    });
  }

  return (
    <div className={styles.container}>
      <GlobiViewer
        sceneJson={scene.sceneJson}
        style={{ width: '100%', height: '500px' }}
        className={styles.viewer}
      />

      <h1 className={styles.title}>{scene.title}</h1>

      <div className={styles.meta}>
        {author && (
          <Link to={`/user/${author.username || author.id}`} className={styles.author}>
            {author.displayName || author.username}
          </Link>
        )}
        <span>·</span>
        <span>♥ {count} likes</span>
        <span>·</span>
        <span>{scene.viewCount || 0} views</span>
        <span>·</span>
        <span>{new Date(scene.created).toLocaleDateString()}</span>
      </div>

      <div className={styles.actions}>
        <LikeButton liked={liked} count={count} onClick={handleLike} />
        <button className={styles.actionBtn} onClick={() => setShowShare(true)}>
          🔗 Share
        </button>
        <button className={styles.actionBtn} onClick={() => setShowEmbed(true)}>
          &lt;/&gt; Embed
        </button>
        <button className={styles.actionBtn} onClick={handleRemix}>
          🔀 Remix
        </button>
        {isOwner && (
          <Link to={`/globe/${id}/edit`} className={styles.actionBtn}>
            ✏️ Edit
          </Link>
        )}
      </div>

      {scene.description && (
        <div className={styles.description}>{scene.description}</div>
      )}

      {scene.tags?.length > 0 && (
        <div className={styles.tags}>
          {scene.tags.map((tag) => (
            <Link key={tag} to={`/search?q=${encodeURIComponent(tag)}`} className={styles.tag}>
              {tag}
            </Link>
          ))}
        </div>
      )}

      {scene.license && (
        <div className={styles.license}>License: {scene.license}</div>
      )}

      {scene.remixOf && scene.expand?.remixOf && (
        <div className={styles.remixInfo}>
          Remixed from <Link to={`/globe/${scene.remixOf}`}>{scene.expand.remixOf.title}</Link>
        </div>
      )}

      {similar.length > 0 && (
        <>
          <h2 className={styles.similarTitle}>Similar Globes</h2>
          <div className={styles.similarGrid}>
            {similar.map((s) => <GlobeCard key={s.id} scene={s} />)}
          </div>
        </>
      )}

      {showEmbed && <EmbedDialog sceneId={id} onClose={() => setShowEmbed(false)} />}
      {showShare && <ShareDialog sceneId={id} title={scene.title} onClose={() => setShowShare(false)} />}
    </div>
  );
}
```

- [ ] **Step 4: Commit**

Note: Route wiring deferred to Task 18.

```bash
cd globi-community && git add src/pages/Detail.* src/hooks/useScene.js && git commit -m "feat: add Detail page with viewer, likes, share, embed, similar"
```

---

## Chunk 5: Create, Edit, Embed, Search, Profile Pages

### Task 13: SceneInput and TagInput components

**Files:**
- Create: `globi-community/src/components/SceneInput.jsx`
- Create: `globi-community/src/components/SceneInput.module.css`
- Create: `globi-community/src/components/TagInput.jsx`
- Create: `globi-community/src/components/TagInput.module.css`

- [ ] **Step 1: Create SceneInput component**

```css
/* globi-community/src/components/SceneInput.module.css */
.tabs {
  display: flex;
  gap: 0;
  margin-bottom: 12px;
}

.tab {
  padding: 8px 16px;
  border: 1px solid var(--border);
  background: white;
  cursor: pointer;
  font-size: 13px;
}

.tab:first-child { border-radius: var(--radius) 0 0 var(--radius); }
.tab:last-child { border-radius: 0 var(--radius) var(--radius) 0; }
.tabActive { background: var(--accent); color: white; border-color: var(--accent); }

.textarea {
  width: 100%;
  min-height: 200px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  font-family: monospace;
  font-size: 13px;
  resize: vertical;
}

.dropzone {
  border: 2px dashed var(--border);
  border-radius: var(--radius);
  padding: 40px;
  text-align: center;
  color: var(--text-muted);
  cursor: pointer;
}

.dropzone:hover { border-color: var(--accent); }

.fileName {
  margin-top: 8px;
  font-size: 13px;
  color: var(--accent);
}

.error {
  color: #c0392b;
  font-size: 13px;
  margin-top: 8px;
}
```

```jsx
// globi-community/src/components/SceneInput.jsx
import { useState, useRef } from 'react';
import styles from './SceneInput.module.css';

export default function SceneInput({ value, onChange }) {
  const [mode, setMode] = useState('paste');
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef(null);

  function handlePaste(e) {
    setError('');
    try {
      const parsed = JSON.parse(e.target.value);
      onChange(parsed, 'json');
    } catch {
      onChange(null);
      if (e.target.value.trim()) setError('Invalid JSON');
    }
  }

  function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setError('');

    const ext = file.name.split('.').pop().toLowerCase();
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        onChange(parsed, ext === 'geojson' ? 'geojson' : ext === 'globi' ? 'globi' : 'json');
      } catch {
        setError('Could not parse file as JSON');
        onChange(null);
      }
    };
    reader.readAsText(file);
  }

  return (
    <div>
      <div className={styles.tabs}>
        <button
          type="button"
          className={`${styles.tab} ${mode === 'paste' ? styles.tabActive : ''}`}
          onClick={() => setMode('paste')}
        >
          Paste JSON
        </button>
        <button
          type="button"
          className={`${styles.tab} ${mode === 'upload' ? styles.tabActive : ''}`}
          onClick={() => setMode('upload')}
        >
          Upload File
        </button>
      </div>

      {mode === 'paste' ? (
        <textarea
          className={styles.textarea}
          placeholder='Paste scene JSON here...'
          defaultValue={value ? JSON.stringify(value, null, 2) : ''}
          onChange={handlePaste}
        />
      ) : (
        <div className={styles.dropzone} onClick={() => fileRef.current?.click()}>
          <input
            ref={fileRef}
            type="file"
            accept=".json,.geojson,.globi"
            onChange={handleFile}
            style={{ display: 'none' }}
          />
          <p>Click to upload .json, .geojson, or .globi file</p>
          {fileName && <p className={styles.fileName}>{fileName}</p>}
        </div>
      )}

      {error && <p className={styles.error}>{error}</p>}
    </div>
  );
}
```

- [ ] **Step 2: Create TagInput component**

```css
/* globi-community/src/components/TagInput.module.css */
.container { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }

.tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  background: var(--bg-warm);
  border-radius: 12px;
  font-size: 13px;
}

.remove {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 14px;
  color: var(--text-muted);
  padding: 0;
  line-height: 1;
}

.input {
  border: none;
  outline: none;
  font-size: 14px;
  padding: 4px;
  min-width: 100px;
  background: transparent;
}
```

```jsx
// globi-community/src/components/TagInput.jsx
import { useState } from 'react';
import styles from './TagInput.module.css';

export default function TagInput({ tags, onChange }) {
  const [input, setInput] = useState('');

  function handleKeyDown(e) {
    if ((e.key === 'Enter' || e.key === ',') && input.trim()) {
      e.preventDefault();
      const tag = input.trim().toLowerCase();
      if (!tags.includes(tag)) {
        onChange([...tags, tag]);
      }
      setInput('');
    } else if (e.key === 'Backspace' && !input && tags.length > 0) {
      onChange(tags.slice(0, -1));
    }
  }

  function remove(tag) {
    onChange(tags.filter((t) => t !== tag));
  }

  return (
    <div className={styles.container}>
      {tags.map((tag) => (
        <span key={tag} className={styles.tag}>
          {tag}
          <button type="button" className={styles.remove} onClick={() => remove(tag)}>&times;</button>
        </span>
      ))}
      <input
        className={styles.input}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={tags.length === 0 ? 'Add tags...' : ''}
      />
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
cd globi-community && git add src/components/SceneInput.* src/components/TagInput.* && git commit -m "feat: add SceneInput and TagInput form components"
```

---

### Task 14: Create/Edit page

**Files:**
- Create: `globi-community/src/pages/Create.jsx`
- Create: `globi-community/src/pages/Create.module.css`

- [ ] **Step 1: Create Create.module.css**

```css
/* globi-community/src/pages/Create.module.css */
.container {
  max-width: 900px;
  margin: 0 auto;
  padding: 24px;
}

.title {
  font-family: var(--font-heading);
  font-size: 24px;
  margin-bottom: 24px;
}

.form { display: flex; flex-direction: column; gap: 20px; }

.field {}

.label {
  display: block;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 6px;
}

.input, .textarea, .select {
  width: 100%;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  font-size: 15px;
  outline: none;
}

.input:focus, .textarea:focus, .select:focus { border-color: var(--accent); }
.textarea { min-height: 100px; resize: vertical; }

.preview {
  width: 100%;
  height: 350px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
}

.radioGroup {
  display: flex;
  gap: 16px;
}

.radioLabel {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  cursor: pointer;
}

.submitBtn {
  padding: 12px 32px;
  background: var(--accent);
  color: white;
  border: none;
  border-radius: var(--radius);
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  align-self: flex-start;
}

.submitBtn:hover { background: var(--accent-hover); }
.submitBtn:disabled { opacity: 0.6; cursor: not-allowed; }

.error {
  color: #c0392b;
  font-size: 14px;
}
```

- [ ] **Step 2: Create Create.jsx**

```jsx
// globi-community/src/pages/Create.jsx
import { useState, useEffect } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import pb from '../api/pb.js';
import SceneInput from '../components/SceneInput.jsx';
import TagInput from '../components/TagInput.jsx';
import GlobiViewer from '../components/GlobiViewer.jsx';
import styles from './Create.module.css';

const CATEGORIES = ['Education', 'Journalism', 'Art', 'Science', 'History', 'Geography', 'Other'];
const LICENSES = ['CC-BY-4.0', 'CC-BY-SA', 'CC0', 'All-Rights-Reserved'];

export default function Create() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { id } = useParams(); // present in edit mode
  const location = useLocation();
  const remixState = location.state; // from remix flow

  const [sceneJson, setSceneJson] = useState(remixState?.sceneJson || null);
  const [sourceFormat, setSourceFormat] = useState('json');
  const [title, setTitle] = useState(remixState?.title || '');
  const [description, setDescription] = useState(remixState?.description || '');
  const [planet, setPlanet] = useState(remixState?.planet || '');
  const [category, setCategory] = useState(remixState?.category || '');
  const [tags, setTags] = useState(remixState?.tags || []);
  const [license, setLicense] = useState('CC-BY-4.0');
  const [visibility, setVisibility] = useState('public');
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isEdit = !!id;

  // Load existing scene for editing
  useEffect(() => {
    if (!id) return;
    pb.collection('scenes').getOne(id).then((record) => {
      if (record.author !== user?.id) {
        navigate('/', { replace: true });
        return;
      }
      setSceneJson(record.sceneJson);
      setTitle(record.title);
      setDescription(record.description || '');
      setPlanet(record.planet || '');
      setCategory(record.category || '');
      setTags(record.tags || []);
      setLicense(record.license || 'CC-BY-4.0');
      setVisibility(record.visibility || 'public');
      setSourceFormat(record.sourceFormat || 'json');
    }).catch(() => navigate('/', { replace: true }));
  }, [id]);

  // Auto-detect planet from scene JSON
  useEffect(() => {
    if (sceneJson?.planet?.id) {
      setPlanet(sceneJson.planet.id);
    }
  }, [sceneJson]);

  function handleSceneChange(json, format) {
    setSceneJson(json);
    if (format) setSourceFormat(format);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!sceneJson || !title.trim()) {
      setError('Title and scene data are required.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      const data = {
        author: user.id,
        title: title.trim(),
        description: description.trim(),
        sceneJson,
        planet,
        category,
        tags,
        license,
        visibility,
        sourceFormat,
      };

      if (remixState?.remixOf) {
        data.remixOf = remixState.remixOf;
      }

      let record;
      if (isEdit) {
        record = await pb.collection('scenes').update(id, data);
      } else {
        record = await pb.collection('scenes').create(data);
      }

      // Upload thumbnail if provided
      if (thumbnailFile) {
        const formData = new FormData();
        formData.append('thumbnail', thumbnailFile);
        await pb.collection('scenes').update(record.id, formData);
      }

      navigate(`/globe/${record.id}`);
    } catch (err) {
      setError(err.message || 'Failed to save.');
    } finally {
      setSaving(false);
    }
  }

  if (!user) {
    navigate(`/login?redirect=${encodeURIComponent(location.pathname)}`, { replace: true });
    return null;
  }

  return (
    <div className={styles.container}>
      <h1 className={styles.title}>{isEdit ? 'Edit Globe' : 'Create Globe'}</h1>

      <form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.field}>
          <label className={styles.label}>Scene Data</label>
          <SceneInput value={sceneJson} onChange={handleSceneChange} />
        </div>

        {sceneJson && (
          <div className={styles.field}>
            <label className={styles.label}>Preview</label>
            <div className={styles.preview}>
              <GlobiViewer sceneJson={sceneJson} style={{ width: '100%', height: '100%' }} />
            </div>
          </div>
        )}

        <div className={styles.field}>
          <label className={styles.label}>Title *</label>
          <input className={styles.input} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Description</label>
          <textarea className={styles.textarea} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={5000} />
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Planet</label>
          <input className={styles.input} value={planet} onChange={(e) => setPlanet(e.target.value)} placeholder="Auto-detected from scene" />
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Category</label>
          <select className={styles.select} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Select...</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Tags</label>
          <TagInput tags={tags} onChange={setTags} />
        </div>

        <div className={styles.field}>
          <label className={styles.label}>License</label>
          <select className={styles.select} value={license} onChange={(e) => setLicense(e.target.value)}>
            {LICENSES.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Visibility</label>
          <div className={styles.radioGroup}>
            {['public', 'unlisted', 'private'].map((v) => (
              <label key={v} className={styles.radioLabel}>
                <input type="radio" name="visibility" value={v} checked={visibility === v} onChange={() => setVisibility(v)} />
                {v.charAt(0).toUpperCase() + v.slice(1)}
              </label>
            ))}
          </div>
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Thumbnail (optional override)</label>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setThumbnailFile(e.target.files?.[0])} />
        </div>

        {error && <p className={styles.error}>{error}</p>}

        <button type="submit" className={styles.submitBtn} disabled={saving}>
          {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Publish'}
        </button>
      </form>
    </div>
  );
}
```

- [ ] **Step 3: Commit**

Note: Route wiring deferred to Task 18.

```bash
cd globi-community && git add src/pages/Create.* && git commit -m "feat: add Create/Edit page with scene input, preview, metadata"
```

---

### Task 15: Embed page

**Files:**
- Create: `globi-community/src/pages/Embed.jsx`

- [ ] **Step 1: Create Embed.jsx**

```jsx
// globi-community/src/pages/Embed.jsx
import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import pb from '../api/pb.js';
import GlobiViewer from '../components/GlobiViewer.jsx';

export default function Embed() {
  const { id } = useParams();
  const [sceneJson, setSceneJson] = useState(null);

  useEffect(() => {
    pb.collection('scenes').getOne(id)
      .then((record) => setSceneJson(record.sceneJson))
      .catch(() => {});
  }, [id]);

  if (!sceneJson) return null;

  return (
    <GlobiViewer
      sceneJson={sceneJson}
      style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh' }}
    />
  );
}
```

Note: The Embed route should NOT render the NavBar. Update `main.jsx` to handle this — Embed is rendered outside the Layout wrapper.

- [ ] **Step 2: Commit**

Note: Route wiring (including placing Embed outside Layout) deferred to Task 18.

```bash
cd globi-community && git add src/pages/Embed.jsx && git commit -m "feat: add Embed page (bare viewer for iframes)"
```

---

### Task 16: Search page

**Files:**
- Create: `globi-community/src/pages/Search.jsx`
- Create: `globi-community/src/pages/Search.module.css`

- [ ] **Step 1: Create Search page**

```css
/* globi-community/src/pages/Search.module.css */
.container {
  max-width: var(--max-w);
  margin: 0 auto;
  padding: 24px;
}

.heading {
  font-family: var(--font-heading);
  font-size: 20px;
  margin-bottom: 20px;
  color: var(--text-muted);
}

.heading strong { color: var(--text); }

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
}

.empty {
  text-align: center;
  padding: 60px 24px;
  color: var(--text-muted);
}

.pagination {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-top: 32px;
}
```

```jsx
// globi-community/src/pages/Search.jsx
import { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import pb from '../api/pb.js';
import GlobeCard from '../components/GlobeCard.jsx';
import styles from './Search.module.css';

const PER_PAGE = 24;

export default function Search() {
  const [searchParams] = useSearchParams();
  const query = searchParams.get('q') || '';
  const [results, setResults] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    if (!query.trim()) return;
    setPage(1);
  }, [query]);

  useEffect(() => {
    if (!query.trim()) return;

    const q = query.trim().replace(/"/g, '\\"');
    const filter = `visibility = "public" && (title ~ "${q}" || description ~ "${q}" || tags ~ "${q}")`;

    pb.collection('scenes').getList(page, PER_PAGE, {
      filter,
      sort: '-likeCount',
      expand: 'author',
    })
    .then((res) => {
      setResults(res.items);
      setTotalPages(res.totalPages);
    })
    .catch(() => setResults([]));
  }, [query, page]);

  if (!query.trim()) {
    return (
      <div className={styles.container}>
        <div className={styles.empty}>Enter a search term above.</div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <h2 className={styles.heading}>
        Results for <strong>"{query}"</strong>
      </h2>

      {results.length === 0 ? (
        <div className={styles.empty}>
          No results found. <Link to="/">Browse all globes</Link>
        </div>
      ) : (
        <div className={styles.grid}>
          {results.map((s) => <GlobeCard key={s.id} scene={s} />)}
        </div>
      )}

      {totalPages > 1 && (
        <div className={styles.pagination}>
          <button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>{page} / {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Commit**

Note: Route wiring deferred to Task 18.

```bash
cd globi-community && git add src/pages/Search.* && git commit -m "feat: add Search page with full-text filtering"
```

---

### Task 17: Profile page

**Files:**
- Create: `globi-community/src/pages/Profile.jsx`
- Create: `globi-community/src/pages/Profile.module.css`

- [ ] **Step 1: Create Profile page**

```css
/* globi-community/src/pages/Profile.module.css */
.container {
  max-width: 900px;
  margin: 0 auto;
  padding: 24px;
}

.header {
  display: flex;
  align-items: center;
  gap: 20px;
  margin-bottom: 24px;
}

.avatar {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  background: var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 32px;
  font-weight: 700;
  color: var(--text-muted);
  flex-shrink: 0;
}

.info {}

.displayName {
  font-family: var(--font-heading);
  font-size: 24px;
  font-weight: 700;
}

.username {
  color: var(--text-muted);
  font-size: 14px;
}

.bio {
  margin-top: 4px;
  font-size: 14px;
}

.stats {
  display: flex;
  gap: 16px;
  margin-top: 4px;
  font-size: 13px;
  color: var(--text-muted);
}

.editBtn {
  margin-left: auto;
  padding: 8px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: white;
  cursor: pointer;
  font-size: 13px;
}

.editBtn:hover { border-color: var(--accent); }

.editForm {
  margin-bottom: 24px;
  padding: 16px;
  background: var(--bg-warm);
  border-radius: var(--radius);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.editInput {
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  font-size: 14px;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
}

.empty {
  text-align: center;
  padding: 60px 24px;
  color: var(--text-muted);
}

.sectionTitle {
  font-family: var(--font-heading);
  font-size: 18px;
  margin-bottom: 16px;
}
```

```jsx
// globi-community/src/pages/Profile.jsx
import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import pb from '../api/pb.js';
import GlobeCard from '../components/GlobeCard.jsx';
import styles from './Profile.module.css';

export default function Profile() {
  const { username } = useParams();
  const { user: currentUser, updateProfile } = useAuth();
  const [profile, setProfile] = useState(null);
  const [scenes, setScenes] = useState([]);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editUsername, setEditUsername] = useState('');

  const isOwner = currentUser && (currentUser.username === username || currentUser.id === username);

  useEffect(() => {
    loadProfile();
  }, [username]);

  async function loadProfile() {
    try {
      let record;
      try {
        record = await pb.collection('users').getFirstListItem(`username = "${username}"`);
      } catch {
        record = await pb.collection('users').getOne(username);
      }
      setProfile(record);

      const scenesResult = await pb.collection('scenes').getList(1, 50, {
        filter: `author = "${record.id}" && visibility = "public"`,
        sort: '-created',
        expand: 'author',
      });
      setScenes(scenesResult.items);
    } catch (err) {
      console.error('Profile not found:', err);
    }
  }

  function startEdit() {
    setEditName(profile.displayName || '');
    setEditBio(profile.bio || '');
    setEditUsername(profile.username || '');
    setEditing(true);
  }

  async function saveEdit(e) {
    e.preventDefault();
    try {
      await updateProfile({
        displayName: editName,
        bio: editBio,
        username: editUsername,
      });
      setEditing(false);
      loadProfile();
    } catch (err) {
      alert('Failed to update profile: ' + err.message);
    }
  }

  if (!profile) return <div className={styles.container}>Loading...</div>;

  const initial = profile.displayName?.[0] || profile.username?.[0] || '?';
  const totalLikes = scenes.reduce((sum, s) => sum + (s.likeCount || 0), 0);

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.avatar}>{initial.toUpperCase()}</div>
        <div className={styles.info}>
          <div className={styles.displayName}>{profile.displayName || profile.username || 'Anonymous'}</div>
          <div className={styles.username}>@{profile.username || profile.id}</div>
          {profile.bio && <div className={styles.bio}>{profile.bio}</div>}
          <div className={styles.stats}>
            <span>{scenes.length} globes</span>
            <span>♥ {totalLikes} likes</span>
          </div>
        </div>
        {isOwner && !editing && (
          <button className={styles.editBtn} onClick={startEdit}>Edit profile</button>
        )}
      </div>

      {editing && (
        <form className={styles.editForm} onSubmit={saveEdit}>
          <input className={styles.editInput} placeholder="Username" value={editUsername} onChange={(e) => setEditUsername(e.target.value)} />
          <input className={styles.editInput} placeholder="Display name" value={editName} onChange={(e) => setEditName(e.target.value)} />
          <input className={styles.editInput} placeholder="Bio" value={editBio} onChange={(e) => setEditBio(e.target.value)} />
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="submit" className={styles.editBtn} style={{ background: 'var(--accent)', color: 'white', border: 'none' }}>Save</button>
            <button type="button" className={styles.editBtn} onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </form>
      )}

      <h2 className={styles.sectionTitle}>Globes</h2>

      {scenes.length === 0 ? (
        <div className={styles.empty}>
          No globes published yet.
          {isOwner && <> <Link to="/create">Create your first globe</Link></>}
        </div>
      ) : (
        <div className={styles.grid}>
          {scenes.map((s) => <GlobeCard key={s.id} scene={s} />)}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Commit**

Note: Route wiring deferred to Task 18.

```bash
cd globi-community && git add src/pages/Profile.* && git commit -m "feat: add Profile page with edit, globe grid, stats"
```

---

## Chunk 6: Final Wiring, Deploy & Verify

### Task 18: Complete main.jsx with all routes

**Files:**
- Modify: `globi-community/src/main.jsx`

- [ ] **Step 1: Finalize main.jsx with all routes**

```jsx
// globi-community/src/main.jsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './hooks/useAuth.js';
import NavBar from './components/NavBar.jsx';
import Gallery from './pages/Gallery.jsx';
import Detail from './pages/Detail.jsx';
import Create from './pages/Create.jsx';
import Login from './pages/Login.jsx';
import Search from './pages/Search.jsx';
import Profile from './pages/Profile.jsx';
import Embed from './pages/Embed.jsx';
import './theme.css';

function Layout({ children }) {
  return (
    <>
      <NavBar />
      {children}
    </>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename="/community">
        <Routes>
          {/* Embed route: no NavBar */}
          <Route path="/globe/:id/embed" element={<Embed />} />

          {/* All other routes: with NavBar */}
          <Route path="*" element={
            <Layout>
              <Routes>
                <Route path="/" element={<Gallery />} />
                <Route path="/globe/:id" element={<Detail />} />
                <Route path="/globe/:id/remix" element={<Detail />} />
                <Route path="/create" element={<Create />} />
                <Route path="/globe/:id/edit" element={<Create />} />
                <Route path="/login" element={<Login />} />
                <Route path="/search" element={<Search />} />
                <Route path="/user/:username" element={<Profile />} />
              </Routes>
            </Layout>
          } />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

- [ ] **Step 2: Verify dev server works with all routes**

```bash
cd globi-community && npx vite
```

Test each route manually: `/community/`, `/community/login`, `/community/create`, `/community/search?q=test`.

- [ ] **Step 3: Commit**

```bash
cd globi-community && git add src/main.jsx && git commit -m "feat: wire all routes in main.jsx"
```

---

### Task 19: Deploy script

**Files:**
- Create: `globi-community/deploy.sh`

- [ ] **Step 1: Create deploy.sh**

```bash
#!/bin/bash
# globi-community/deploy.sh
# Build and deploy to cyon.ch
set -e

echo "Building..."
npx vite build

echo "Uploading to cyon..."
# Upload built files, preserve .htaccess on server
rsync -avz --delete \
  --exclude='.htaccess' \
  dist/ salach@s003.cyon.net:/home/salach/public_html/globi.world/community/

echo "Done! Live at https://globi.world/community/"
```

- [ ] **Step 2: Make executable**

```bash
chmod +x globi-community/deploy.sh
```

- [ ] **Step 3: Build and deploy**

```bash
cd globi-community && bash deploy.sh
```

Expected: Build succeeds, files uploaded, `https://globi.world/community/` loads the React app.

- [ ] **Step 4: Verify live site**

```bash
curl -s -o /dev/null -w '%{http_code}' https://globi.world/community/
curl -s -o /dev/null -w '%{http_code}' https://globi.world/community/api/health
```

Expected: Both return 200.

- [ ] **Step 5: Commit**

```bash
cd globi-community && git add deploy.sh && git commit -m "feat: add deploy script for cyon"
```

---

### Task 20: End-to-end smoke test

- [ ] **Step 1: Test login flow**

Open `https://globi.world/community/login`, enter email, receive OTP, log in.

- [ ] **Step 2: Test create flow**

Click "+ Create", paste a sample scene JSON (e.g., from one of the existing examples), fill in title/tags/category, publish.

- [ ] **Step 3: Test gallery**

Verify the published globe appears on the gallery page.

- [ ] **Step 4: Test detail page**

Click the globe card, verify viewer renders, like button works, share/embed dialogs open.

- [ ] **Step 5: Test search**

Search for the globe by title, verify it appears in results.

- [ ] **Step 6: Test profile**

Click author name, verify profile page shows with the globe.

- [ ] **Step 7: Test embed**

Open `https://globi.world/community/globe/SCENE_ID/embed`, verify bare viewer renders.

- [ ] **Step 8: Final commit**

```bash
cd globi-community && git add -A && git commit -m "chore: complete community platform MVP"
```
