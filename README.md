# Longhand

A small word processor. One codebase builds three things:

- `dist/artifact/index.html`: the hosted version (loads its two libraries from a CDN)
- `dist/standalone/Longhand.html`: a single self-contained page for any browser
- `dist/app/`: the desktop program (Electron), packaged into the Windows .exe files

## Layout

- `src/index.html`, `src/app.css`: page shell and styles
- `src/js/01-core.js`: helpers, state, document styles, images, HTML sanitiser, selection, undo
- `src/js/02-layout.js`: pagination (page breaks, paragraph splitting, tables), ruler, editing commands
- `src/js/03-formats.js`: .docx export and import, HTML and plain text
- `src/js/04-files.js`: saving and opening (desktop bridge, browser file pickers, downloads), drafts, printing
- `src/js/05-ui.js`: dialogs, menus, toolbar, find and replace, keyboard and mouse events, start-up
- `desktop/main.js`, `desktop/preload.js`: the desktop program's main process and its bridge to the page
- `desktop/builder.json` (single-file portable .exe), `desktop/builder-setup.json` (one-click installer)
- `desktop/afterPack.cjs`: stamps the icon and name into the Windows executable
- `test/`: Puppeteer scripts used to test the browser build (`t*.mjs`) and the desktop build (`td*.mjs`)

## Build

Needs Node 20 or newer.

    npm install
    node build.mjs                                                          # builds all three variants into dist/
    npx electron . --no-sandbox   (run from dist/app to try the desktop program on your own computer)
    npx electron-builder --win portable --x64 --config desktop/builder.json        # dist/win/Longhand.exe
    npx electron-builder --win nsis --x64 --config desktop/builder-setup.json      # dist/setup/Longhand Setup.exe

Building the Windows installer works as-is on Windows and on macOS. On Linux, electron-builder 25 asks for
wine to make the uninstaller; the builds so far were made on Linux by changing one line in
`node_modules/app-builder-lib/out/targets/nsis/NsisTarget.js` so that the `isMacOsCatalina()` branch
(which uses the built-in `UninstallerReader`) also runs when `process.platform === "linux"`.

A Mac build of the desktop program is `npx electron-builder --mac` on a Mac (not set up or tested yet).

## Notes

- The executables are not code-signed, so Windows shows a SmartScreen warning on first run.
- Tested with automated Chrome and with the desktop program on Linux. Not yet run on Windows itself,
  and files have not been opened in Microsoft Word itself.
