# Roblox Asset Uploader

A small Express website for uploading Roblox Model assets through Roblox Open Cloud.

## Repository layout
The website files are in the repository root. There is no `public/` folder.

- `index.html` — website page
- `style.css` — styling
- `app.js` — browser-side interactions
- `server.js` — backend API proxy
- `package.json` — dependencies and start command

## Run locally
1. Install Node.js 18 or newer.
2. Open a terminal in this repository.
3. Run `npm install`
4. Run `npm start`
5. Visit http://localhost:3000

## GitHub and API key safety
The Roblox API key is entered into the website when it is used. It is not hardcoded in any repository file, saved to local storage, or written to a database or server log. The backend receives the key for the request and forwards it to Roblox.

Keep `.gitignore` in the repository. Never commit real API keys, `.env` files, or screenshots containing secrets. If a key is ever committed or shared, revoke it and create a new one.

Only deploy this app to a hosting account you control. The hosted backend temporarily receives keys submitted to it, so the hosting provider and people with server access may be able to inspect request data while it is being handled. Use HTTPS and do not use a public instance you do not trust.

## Upload modes
- **Create New Asset:** creates a new Model asset.
- **Rewrite Existing Asset:** targets an existing Model asset ID. Roblox's documented content replacement workflow for existing models currently supports FBX.

Supported new-upload extensions in this app: `.fbx`, `.gltf`, `.glb`, `.rbxm`, `.rbxmx`. Per-file limit: 20 MB. The app uploads one asset per request, not a whole folder as one asset.

See the official [Roblox Assets API documentation](https://create.roblox.com/docs/cloud/guides/usage-assets).
