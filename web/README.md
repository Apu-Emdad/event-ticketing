# Event ticketing web

React, strict TypeScript, Vite and Mantine.

```bash
corepack enable
yarn install
cp .env.example .env
yarn dev
```

Open http://localhost:5001. The API must run on the address in `.env`.

| Command          | What it does              |
| ---------------- | ------------------------- |
| `yarn dev`       | Start with hot reload     |
| `yarn build`     | Build into `dist/`        |
| `yarn lint`      | Run oxlint                |
| `yarn typecheck` | Check types               |
| `yarn test`      | Run the tests             |
| `yarn format`    | Format code with Prettier |

## Folders

- `src/app`: providers, router, store
- `src/features`: one folder per area (auth, seats, bookings, dashboard)
- `src/shared`: API client, layout, shared UI, constants
- `src/theme`: colors and fonts
- `src/test`: test setup and fake API
