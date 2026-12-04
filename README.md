# AssetFlow

AssetFlow is a small Express website for submitting Roblox Open Cloud model asset create/update requests.

## Run locally

1. Install Node.js 20 or newer.
2. In this folder, run `npm install`.
3. Run `npm start`.
4. Open `http://localhost:3000`.
5. Paste your Roblox Open Cloud API key into the page when uploading.

## Deploying

Deploy this repository to a Node.js host that supports Express. Set the start command to `npm start` and use HTTPS. Do not commit API keys or put them in frontend JavaScript, GitHub Pages, or public environment files.

## Important notes

- The API key is submitted to the backend for the request and is not saved by this app.
- The server logs only a generic error message; it does not log the key or request body.
- New uploads are submitted as Roblox `Model` assets.
- Existing asset replacement currently accepts FBX only.
- Roblox API key permissions, asset ownership, creator ID, accepted formats, and API availability are controlled by Roblox. The API may reject a request if the key lacks the required permissions or the account/asset is not eligible.
- The app has no hard-coded file-size cap and uploads one model file per request. The hosting provider, network, and Roblox API can still enforce request-size, timeout, memory, or asset-size limits; very large uploads may fail on a free hosting plan.
- A successful HTTP response means Roblox accepted the request, not necessarily that processing has finished. Check the returned operation information in the response/server-side Roblox tools if Roblox returns an operation ID.

## Repository layout

All website files are in the repository root. There is no `public/` folder.
