# facet
## Derma Preview

Open `docs/index.html` in a browser. The page loads a sample server browser and updates the preview as you edit the Lua. Click a warning to select its source line.

Facet supports literal `vgui.Create` and `panel:Add` calls for frames, panels, buttons, labels, and scroll panels. It reads common layout and text setters such as `SetSize`, `SetPos`, `SetText`, `Dock`, `DockPadding`, and `DockMargin`. Layout and styling are approximate. Callbacks, control flow, and game APIs are outside the preview.

The preview uses Facepunch’s [frame defaults](https://github.com/Facepunch/garrysmod/blob/master/garrysmod/lua/vgui/dframe.lua), [scroll canvas layout](https://github.com/Facepunch/garrysmod/blob/master/garrysmod/lua/vgui/dscrollpanel.lua), and [font definitions](https://github.com/Facepunch/garrysmod/blob/master/garrysmod/lua/derma/init.lua) as references. The browser draws the controls with its own CSS.

For GitHub Pages, choose **Deploy from a branch** and select `main` and `/docs` in repository **Settings → Pages**. The site uses static files and needs no build step.

Run `node tests/derma.cjs` to check parsing, layout, and warning line numbers.
