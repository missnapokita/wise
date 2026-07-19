# MLBB BNK Web Tool — GitHub Pages

Static browser tool para sa:

- pag-open ng Wwise `.bnk`
- pag-list at pag-extract ng embedded `.wem`
- pag-replace ng WEM habang pinapanatili ang media ID
- pag-download ng modified BNK

## Hindi nito kayang gawin

Hindi kayang mag-convert ng WAV/MP3 → valid Wwise WEM sa GitHub Pages dahil native/proprietary ang Audiokinetic encoder (`WwiseConsole.exe`).

Kailangan munang gumawa ng `.wem` gamit ang Wwise sa Windows, pagkatapos gamitin itong web tool para sa BNK replacement.

## Deploy sa GitHub Pages

1. Gumawa ng bagong GitHub repository.
2. Upload ang:
   - `index.html`
   - `style.css`
   - `app.js`
3. Repository **Settings → Pages**
4. Piliin:
   - Source: `Deploy from a branch`
   - Branch: `main`
   - Folder: `/ (root)`
5. Save.

## Privacy

Lahat ng parsing at file replacement ay nangyayari locally sa browser. Walang file na ina-upload sa server.

## Supported BNK

Normal Wwise SoundBanks na may `DIDX` at `DATA` chunks.

Hindi supported:
- encrypted/custom BNK containers
- external-media-only banks
- WAV/MP3 encoding
