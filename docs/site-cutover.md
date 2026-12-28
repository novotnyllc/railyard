# Public site domain

[Railyard and Roundhouse](https://railyard.express/) share a static Astro
site published by the Railyard repository. The custom-domain cutover is
complete. Older project links may still mention the GitHub Pages base.

- Keep [the configured root and canonical origin](../site/src/config/site.mjs)
  consistent with [CNAME](../site/public/CNAME).
- Preserve existing routes and the [legacy redirects](../site/astro.config.mjs).
- Run the [site checks](../site/README.md) before publication. Once Pages
  deploys, verify the homepage, a nested guide, a redirect, a diagram,
  the stylesheet, icons, social image and canonical URLs on the public host.
- The footer reads the marketplace during the build. Check the published
  catalog against the installed release when verifying a plugin update.
