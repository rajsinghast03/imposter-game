# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Background music & in-app search

The floating 🎵 player plays free radio presets, game-night mixes and pasted
YouTube/Spotify links — and in online rooms the host's pick is synced so
everyone hears the same track (players get a join card that starts the video
at the right spot).

**Optional: in-app YouTube search.** Without a key everything above still
works; searching from inside the panel needs a free YouTube Data API key (once):

1. console.cloud.google.com → new project → "APIs & Services" → enable **YouTube Data API v3**.
2. "Credentials" → **Create credentials → API key**.
3. Restrict it: Application restrictions → **HTTP referrers** → add your Vercel
   domain (e.g. `https://imposter-game.vercel.app`) and `http://localhost:5173`.
4. Put the key in `.env.local` (dev) and the Vercel project env vars (prod):
   ```
   VITE_YOUTUBE_API_CONFIG=AIza…
   ```

**Why `_CONFIG` and not `_API_KEY`:** Vercel warns about variables that combine
a public prefix (`VITE_`) with a keyword like `KEY` — those ship to the browser.
This one is *intended* to be public: a quota-capped, referrer-restricted browser
key, same class as the Firebase config, so the name declares that intent. The
value is still in the JS bundle — it is never a secret. A genuinely private
credential must never get a `VITE_` prefix (then it stays on the build server,
out of the client bundle).

The free tier allows 10,000 units/day; a search costs 100 → ~100 searches/day.
Never commit `.env.local` — it's gitignored.

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```
