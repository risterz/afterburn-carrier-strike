# Cloudflare Pages deployment

This site is static. Connect GitHub repository `risterz/afterburn-carrier-strike` in Cloudflare Pages:

- Production branch: `main`
- Build command: leave empty
- Build output directory: `/`
- Deploy command: none

Cloudflare Pages then deploys each push to `main` automatically.

The GitHub OAuth token available in this session cannot create workflow files because it lacks the `workflow` scope. This project therefore uses Cloudflare Pages' native Git integration instead of committing an Actions workflow.
