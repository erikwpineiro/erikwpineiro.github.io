# erikwpineiro.github.io

My personal site — erikpineiro.com

## How it is structured

Content and style are fully separated:

| File           | What it is                                             | Edit it when...               |
|----------------|--------------------------------------------------------|-------------------------------|
| `content.json` | All site information (name, career, links, about)      | You change what the site SAYS |
| `style.css`    | The current theme (dark terminal look)                 | You change how the site LOOKS |
| `app.js`       | Renders content.json into the page + animations        | Rarely — structural changes   |
| `index.html`   | Minimal skeleton that ties it together                 | Almost never                  |

To preview locally: `python3 -m http.server 8000` then open http://localhost:8000

## Swapping the style

1. Write a new stylesheet (e.g. `style-light.css`) — colors, fonts, layout only.
2. Point `index.html`'s `<link rel="stylesheet">` tag at it.
3. Done — content is untouched, everything re-themes automatically.

The current theme's colors/fonts are grouped in the `:root` block at the top of
`style.css`, so even a quick reskin is just editing those variables.

`index.legacy.html` is a backup of the old single-file version.
