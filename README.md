# AFTERBURN II // CARRIER STRIKE

> **Take the sky back.** A browser-first carrier combat game built for fast sorties, hard choices, and cinematic fleet battles.

[![Play live](https://img.shields.io/badge/PLAY_LIVE-FF6B35?style=for-the-badge&logo=cloudflare&logoColor=white)](https://afterburn-carrier-strike.harisharraz02.workers.dev)
[![Deploy with Cloudflare](https://img.shields.io/badge/CLOUDFLARE-PAGES-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)](https://pages.cloudflare.com/)

![Afterburn II main menu](docs/afterburn-ii-menu.png)

## ✦ What is this?

`AFTERBURN II` is a self-contained HTML5 flight-combat experience. Launch from the carrier, master a mixed aircraft roster, and survive the Kestrel Archipelago campaign.

- **12 aircraft** to fly
- **Fleet Battle** and story acts
- Railguns, split seekers, attack drones, and sonar-guided weapons
- No backend required: static hosting ready
- Works from a local folder or any static CDN

## ⚡ Run locally

```bash
python -m http.server 8080 -d .
```

Open `http://localhost:8080`.

## 🚀 Deploy with Cloudflare Pages

This repository is configured for GitHub-driven deployment.

1. Create a Cloudflare Pages project.
2. Select **Connect to Git** and choose this repository.
3. Set **Build command** to empty.
4. Set **Build output directory** to `/`.
5. Deploy.

Every push to `main` triggers a new deployment.

## 🛰️ Project shape

```text
.
├── index.html       # game entry point
├── *.js             # bundled game systems
├── *.mp3            # sound and radio assets
├── *.png / *.jpg    # visual assets
└── mark.svg         # browser icon
```

## License

See `LICENSE`.

---

<div align="center">✦ AFTERBURN II // CARRIER STRIKE ✦</div>


