# AssetFlow — Roblox Permissions Manager

AssetFlow scans a Roblox user's returned inventory for audio and animation assets, then requests permission for a Roblox experience (Universe) to use them.

## Files

All files are in the repository root. No folders are required.

## Deploy

1. Upload all files in this ZIP to the root of your GitHub repository.
2. Connect the repository to your Node hosting service (for example, Render).
3. Set the build command to `npm install`.
4. Set the start command to `npm start`.
5. Use Node.js 20 or newer.

No API key is stored in the repository or in browser local storage. The key is sent to the server only when you click Scan or Grant.

## Roblox API key permissions

The API key needs:
- `user.inventory-item:read` to read the user's inventory.
- `asset-permissions:write` to grant the experience permission to use the assets.

The key must also have access to the relevant user and target experience. The target ID must be the experience's **Universe ID**, not its Place ID.

## Use

1. Open the deployed website.
2. Enter the Roblox Open Cloud API key.
3. Enter the asset owner's numeric User ID.
4. Enter the target experience's numeric Universe ID.
5. Click **Scan inventory** and review the counts and preview.
6. Click **Grant permissions** and confirm the browser prompt.

## Important limitations

- The scan can only find assets returned by the Roblox inventory endpoint for that user and API key. It does not guarantee discovery of group-owned, private, or otherwise inaccessible assets.
- Roblox may reject individual assets or the target experience if the API key does not have the required access.
- The permission endpoint is subject to Roblox API behavior and rate limits.
- Review the target Universe ID carefully before confirming. This tool grants use permission; it does not upload or rewrite assets.

## Troubleshooting

- `401` / `403`: check the API key, scopes, and access to the user and experience.
- No matching assets: confirm the User ID and whether the inventory endpoint returns the user's development audio/animation assets.
- `404`: confirm the Roblox API endpoint and that the asset/experience is accessible.
- Hosting error: check that Node 20+ is selected and `npm install` completed.
