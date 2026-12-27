# FlipCourt — Pickleball Flip Scoreboard for iPhone

Clean, high-contrast flip scoreboard PWA designed for iPhone Safari (portrait handheld & courtside landscape).

## Features
- **Flip Scoreboard UI** (Flipsco / Flip Scoreboard inspired): 3D split-flap number cards with metallic rings, center hinge crease, stack depth shadow, synthesized flip-click sound, and `Game Point` glow.
- **Touch & Gesture Scoring**: Tap anywhere on a team's flip card for `+1`; swipe down or tap `−` for `−1`.
- **Hands-Free Voice Scoring** (SayScore + ScoreFox inspired): Say your selected team color (e.g., `"Blue"` or `"Red"`, or any chosen color from the 10-color palette), player first names, `"left"`/`"right"`, `"undo"`, `"swap"`, `"score"`, or `"reset game"`. Includes optional `"Score"` wake word, phonetic alias matching, cooldown debounce, and spoken score announcements.
- **Settings Sheet**:
  - Singles (`1v1`) or Doubles (`2v2`).
  - Winning point `11` or `15` (optional `Win by 2` toggle and `Side-out 0-0-2` callout toggle).
  - 10 high-contrast selectable team colors (default **Blue** vs **Red**; auto-swaps to prevent duplicate color collisions).
  - Team shuffling from your saved Court Roster.
- **Contacts & WhatsApp Group Import**:
  - **Phone Contacts**: Uses native Contact Picker API when enabled, plus reliable `.vcf` vCard file import on all iPhones.
  - **WhatsApp Group**: Because WhatsApp does not allow third-party apps or web pages on iOS to read group members directly, FlipCourt extracts unique names from either a copied member list (`Alex, Sam, Jordan`) or an exported WhatsApp `_chat.txt` file.

## Run Locally & Open on iPhone
1. Serve this folder over HTTP/HTTPS (for example, `python3 -m http.server 8765` for local layout testing, or deploy to any free HTTPS host like GitHub Pages / Netlify / Cloudflare Pages for live iPhone microphone access).
2. Open the URL in **Safari** on iPhone.
3. Tap **Share → Add to Home Screen** to install **FlipCourt** as a full-screen offline-capable app.

> **Voice Scoring on iPhone:** Safari requires HTTPS (or `localhost`) for live microphone access via Web Speech API. Use **Settings → Voice & Audio → Test voice phrase matching** anytime to test color/name matching without a mic.

## Files
- [index.html](index.html) — App shell, scoreboard, native `<dialog>` sheets
- [styles.css](styles.css) — Layered responsive styles, 3D split-flap animation, safe-area insets
- [app.js](app.js) — Game engine, voice recognition, Web Audio clicks, Contacts/WhatsApp parsers
- [manifest.json](manifest.json) & [sw.js](sw.js) — Installable PWA & offline cache
- `icon.svg`, `icon-180.png`, `icon-192.png`, `icon-512.png` — Home Screen icons
