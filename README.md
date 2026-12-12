# Pokémon: Bronze Empire — Creator Console

A private HTML/CSS/JavaScript dashboard with a small Node.js backend for granting Roblox asset-use permissions to a target experience.

## Included branding assets
- `public/bronze-empire-banner.jpeg` — wide hero banner.
- `public/bronze-empire-logo.png` — login and sidebar logo.
- `public/bronze-empire-feature.jpeg` — secondary feature artwork.

## Requirements
- Node.js 20+
- A Roblox Open Cloud API key with the required asset-permissions access for the target experience.
- A Roblox Universe ID (not a Place ID).

## Run locally
1. Extract the project.
2. Run `npm install`.
3. Copy `.env.example` to `.env`.
4. Set `ROBLOX_API_KEY`, `ADMIN_PASSWORD`, and a random `SESSION_SECRET` of at least 32 characters.
5. Run `npm start`.
6. Open `http://localhost:3000`.

For a public HTTPS deployment set `COOKIE_SECURE=true`.

## Security
- The Roblox API key is used only by `server.js`; it is never sent to the browser.
- The dashboard has password-protected, signed, HTTP-only sessions and login rate limiting.
- Do not commit `.env` or publish your API key.
- Use only asset IDs you own or are authorized to manage.
- Roblox decides whether each requested asset permission can be granted. This dashboard does not bypass ownership or API-key scopes.

## API behavior
The server sends permission-grant requests to Roblox's Asset Permissions API. Confirm the current endpoint, request body, required API-key scopes, batch limits, and response schema in Roblox's official Open Cloud documentation before production use. API contracts and platform limits can change.
