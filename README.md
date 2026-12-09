# Image Compressor

A zero-dependency static website for compressing and converting images locally in the browser—built for students in a website-creating course.

## Features

- **100% local processing**: Uses the browser's Canvas API (`createImageBitmap` / `HTMLCanvasElement.toBlob`). No images are uploaded to any server.
- **Any common image input**: Supports PNG, JPEG, WebP, GIF, BMP, AVIF, and SVG (plus HEIC on browsers with native support).
- **WebP or JPEG output**: Switch between WebP (smaller files, keeps transparency) and JPEG (universal support, customizable transparent fill color).
- **Bulk compression & ZIP download**: Drag and drop, browse, or paste multiple images and download them individually or together as a `.zip` archive (built locally with no external libraries).
- **Quality & resize controls**: Fine-tune quality with a slider or student-friendly presets (`Smaller 65%`, `Balanced 80%`, `High 90%`), and optionally resize wide photos to common web widths (`1920 px`, `1200 px`, `800 px`).
- **Before / after comparison**: Click any compressed image to drag a split-screen comparison slider before downloading.

## Running or Hosting

No build step or server is required:

- **Open locally**: Double-click `index.html`, or run a quick static server such as `python3 -m http.server 8000`.
- **Deploy anywhere**: Upload `index.html`, `styles.css`, `app.js`, `compressor.js`, and `zip.js` to GitHub Pages, Cloudflare Pages, Netlify, or any static host.
