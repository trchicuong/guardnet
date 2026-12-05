# Contributing to GuardNet

Thank you for helping make open-source browser security better.

## Branch Conventions

- **`main`**: Extension source (`src/`), rulesets (`data/`), scripts (`scripts/`), and tests (`tests/`).
- **`page`**: Landing page source only (deployed to Netlify).

Open pull requests against `main` for extension changes or `page` for website updates.

## Development Workflow

1. Fork the repository and create a feature branch from `main`.
2. Make changes while preserving strict clean-architecture boundaries:
   - `src/core/` must remain 100% pure TypeScript with zero DOM or `chrome.*` API dependencies.
   - `src/ui/` must follow our Apple design language using the single unified Apple font stack, zero emojis, and zero decorative gradients.
3. Run the full verification suite before submitting a PR:

```bash
npm run build:feeds
npm run type-check
npm run lint
npm test
npm run build
npm run test:e2e
```
