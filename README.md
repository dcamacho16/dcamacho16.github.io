# dcamacho.site

Source for my personal site at [dcamacho.site](https://dcamacho.site), where I write about the projects I build, mostly embedded systems and signal processing, and keep my CV.

The posts are on the [blog](https://dcamacho.site/blog/), and the code for the projects behind them is in my other repositories, like [sdp-minihvac](https://github.com/dcamacho16/sdp-minihvac).

## Running it locally

The site is built with Jekyll. With Docker installed:

```bash
docker compose up
```

Then open http://localhost:8080. Posts go in `_posts/`, project pages in `_projects/` and the CV data in `_data/cv.yml`.

Pushing to `main` builds the site with GitHub Actions and publishes it to GitHub Pages.

## Credits

Built on the [al-folio](https://github.com/alshedivat/al-folio) theme by Maruan Al-Shedivat and contributors, under the MIT license (see `LICENSE`). The theme's own documentation is kept in `INSTALL.md`, `CUSTOMIZE.md` and `FAQ.md`.
