# Site Restyle

Change how any website looks. It works in Ardia, Chrome and other Chromium browsers.

## Install

1. Unzip this folder somewhere permanent. The browser reads it from there each time it starts.
2. In Ardia, open Settings, find Chrome extensions and choose **Load Unpacked Extension…**. In Chrome, open `chrome://extensions`, turn on **Developer mode** and click **Load unpacked**.
3. Choose the `site-restyle` folder.
4. Open a website and click the Site Restyle icon, or press Alt+Shift+R.

To update, unzip the new version over the same folder and click the reload button on the extension. Your settings stay.

## Features

- **Dark mode:** On (skips sites that are already dark), Match my computer, or Always flip.
- **Quick looks:** Normal, Dim, Warm, Gray and Bold, plus sliders to fine-tune.
- **Font and letters:** any font installed on your computer, and lowercase, capitals or title case.
- **Hide something:** click any part of a page to hide it. Up arrow selects more, Escape finishes.
- **Custom CSS** for anything else.
- **All sites:** one style for everything. A site's own settings win, and switching a site off stops both.
- **Share this look:** copy a code and paste it on another computer. Codes with custom CSS ask first.
- **Manage page:** every site you've changed, with on/off, remove, backup and restore.
- **Shortcuts:** Alt+Shift+R opens the panel. Alt+Shift+P pauses or resumes the current site.

## Design

- **Why:** Ardia has no per-site styling yet (ardia-browser/ardia issue 667), and its plugins don't run on Windows or Linux.
- **Approach:** a Chrome extension. A change to the browser itself would need a full build and could clash with the work already under way there.
- **Settings:** saved per site on this computer. `www` and the bare domain share settings. Subdomains are separate unless you include them.
- **Privacy:** it makes no network requests of its own. It runs on every website because it has to apply your settings as pages load.

## Limits

- Very bright, pure colors in pictures look duller in dark mode.
- A site that is dark by default may flash the first time you open it after starting the browser, until it is recognised as dark.
- Hidden parts can come back if a site changes its layout. Hide them again.
- It can't change what's inside embedded frames, though it can hide a whole frame.
- There is no text size control, because browser zoom already remembers a size per site.
- It can't run your own JavaScript.
