# GuardNet Landing Page (`page` branch)

Static marketing and download portal for **GuardNet**, deployed on **Netlify**.

## Netlify Build Settings

- **Branch to deploy**: `page`
- **Build command**: `npm run build`
- **Publish directory**: `dist`

Download links query the official repository's GitHub Releases API (`https://api.github.com/repos/trchicuong/guardnet/releases/latest`) directly from the browser, with a clean fallback to `https://github.com/trchicuong/guardnet/releases/latest`.
