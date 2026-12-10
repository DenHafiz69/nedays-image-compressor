# Image Compressor

A zero-dependency static website for compressing and converting images locally in the browser—built for students in a website-creating course.

## Features

- **100% local processing**: Uses the browser's Canvas API (`createImageBitmap` / `HTMLCanvasElement.toBlob`). No images are uploaded to any server.
- **Any common image input**: Supports PNG, JPEG, WebP, GIF, BMP, AVIF, and SVG (plus HEIC on browsers with native support).
- **WebP or JPEG output**: Switch between WebP (smaller files, keeps transparency) and JPEG (universal support, customizable transparent fill color).
- **Bulk compression & ZIP download**: Drag and drop, browse, or paste multiple images and download them individually or together as a `.zip` archive (built locally with no external libraries).
- **Quality & resize controls**: Fine-tune quality with a slider or student-friendly presets (`Smaller 65%`, `Balanced 80%`, `High 90%`), and optionally resize wide photos to common web widths (`1920 px`, `1200 px`, `800 px`).
- **Before / after comparison**: Click any compressed image to drag a split-screen comparison slider before downloading.

## Running Locally (Windows, macOS, Linux)

No build tools, dependencies, or server installation are required.

### 1. Get the files

- **Without Git**: Click **Code → Download ZIP** on GitHub, then extract the folder.
- **With Git**:
  ```bash
  git clone https://github.com/DenHafiz69/nedays-image-compressor.git
  cd nedays-image-compressor
  ```

### 2. Open the app

#### Option A: Double-click (easiest — Windows, macOS, and Linux)

1. Open the project folder in **File Explorer** (Windows), **Finder** (macOS), or your **File Manager** (Linux).
2. Double-click `index.html` to open it in your default browser (or right-click `index.html` → **Open with** → Chrome, Firefox, Edge, or Safari).

#### Option B: Local web server (optional)

If you prefer serving the files over `http://localhost:8000`, open a terminal in the project folder and run one of the commands below:

- **Windows (Command Prompt or PowerShell)**:
  ```powershell
  py -m http.server 8000
  ```
  *(If `py` is not recognized, try `python -m http.server 8000`.)*

- **macOS (Terminal)**:
  ```bash
  python3 -m http.server 8000
  ```

- **Linux (Terminal)**:
  ```bash
  python3 -m http.server 8000
  ```

- **Any OS with Node.js**:
  ```bash
  npx serve .
  ```

Then open [http://localhost:8000](http://localhost:8000) in your browser (or the URL printed by `npx serve`). Press `Ctrl + C` in the terminal to stop the server when you are done.

## Hosting Online

Upload `index.html`, `styles.css`, `app.js`, `compressor.js`, `zip.js`, and `favicon.svg` to GitHub Pages, Cloudflare Pages, Netlify, or any static host.

## License

This project is open source and licensed under the [GNU General Public License v3.0](LICENSE) (GPL-3.0).
