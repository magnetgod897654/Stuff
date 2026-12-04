# AssetFlow

AssetFlow is an Express website for uploading Roblox model assets and synchronizing the completed asset ID to Firebase Realtime Database at the single root key `/mmid`.

## What the Firebase integration does

- After Roblox confirms an upload/update operation is complete, AssetFlow extracts the **asset ID** (not the temporary operation ID).
- It writes that ID to the single Firebase location `/mmid`.
- A later successful new-asset upload overwrites the old `/mmid` value. It does not create a history or duplicate entries.
- If Roblox reports failure, the operation times out, or Firebase is unavailable, AssetFlow does not intentionally overwrite the previous value.
- For an update of an existing asset, the existing asset ID is written back to `/mmid` after Roblox confirms the update.

**Important for your Roblox loader:** In the script you supplied, `mmid` is passed to `InsertService:LoadAsset(mmid)`, and then the code looks for a child named `MainModule`. Therefore `/mmid` must contain the ID of the uploaded **Model asset that contains `MainModule`**, not a separate ModuleScript asset ID.

## Firebase setup

1. AssetFlow is already configured to target `https://pbeautoupload-default-rtdb.firebaseio.com`.
2. In Render, open your AssetFlow Web Service → **Environment** and add:
   - `FIREBASE_DATABASE_URL` = `https://pbeautoupload-default-rtdb.firebaseio.com`
   - `FIREBASE_DATABASE_AUTH_TOKEN` = the Firebase Realtime Database auth token/legacy secret you supplied. Enter it directly in Render's private Environment settings; do not put it in GitHub, `.env.example`, `app.js`, or a Roblox script.
3. Save the environment changes and redeploy/restart the service.

Alternatively, you can omit `FIREBASE_DATABASE_AUTH_TOKEN` and configure `FIREBASE_SERVICE_ACCOUNT_JSON` with a service-account JSON key. The server supports either method. Prefer a restricted, purpose-specific credential where possible. The `.gitignore` excludes `.env` files. Never create a public write rule: writes are made only by AssetFlow's backend.

### Realtime Database rules

Your Roblox server script below reads `/mmid` without a Firebase login, so allow public **read-only** access to that one value. Keep writes disabled for clients. In the Realtime Database Rules tab, use:

```json
{
  "rules": {
    "mmid": {
      ".read": true,
      ".write": false
    }
  }
}
```

Firebase Admin SDK writes from AssetFlow bypass these client security rules. Anyone who knows the database URL can read the current asset ID, but they cannot write it through the public database API.

## Update your Roblox loader

Enable **Allow HTTP Requests** in your Roblox experience's security settings. Then replace your hard-coded line:

```lua
local mmid = 114139440257163
```

with this server-side lookup:

```lua
local HttpService = game:GetService("HttpService")
local firebaseUrl = "https://YOUR-PROJECT-default-rtdb.firebaseio.com/mmid.json"
local firebaseResponse = HttpService:GetAsync(firebaseUrl)
local mmid = tonumber(HttpService:JSONDecode(firebaseResponse))
assert(mmid, "Firebase did not return a valid mmid")
```

Replace the example URL with your actual Realtime Database URL, followed by `/mmid.json`. Keep this code in a server Script, not a LocalScript. The rest of your supplied loader can continue using `mmid` with `InsertService:LoadAsset(mmid)`.

## Roblox API key permissions

The Roblox Open Cloud API key needs permission to create/update the relevant model asset and to read operation status. In practice, configure the key with the required asset write and asset read permissions for the creator/asset scope. The upload is asynchronous, so AssetFlow polls Roblox's operation endpoint until it gets the final asset ID before writing Firebase.

## Run locally

1. Install Node.js 20 or newer.
2. In this folder, run `npm install`.
3. Set `FIREBASE_DATABASE_URL` and `FIREBASE_SERVICE_ACCOUNT_JSON` in your local environment (or a private `.env` file loaded by your own development setup; never commit it).
4. Run `npm start`.
5. Open `http://localhost:3000`.
6. Paste your Roblox Open Cloud API key into the page when uploading.

## Deploying to Render

Connect the GitHub repository as a Node Web Service. Use build command `npm install` and start command `npm start`. Add both Firebase environment variables in Render's Environment settings. Do not commit API keys or service-account credentials.

## Important notes

- New uploads are submitted as Roblox `Model` assets.
- Existing asset replacement currently accepts FBX only, consistent with the current AssetFlow UI/API workflow.
- The previous 20 MB application-level upload limit is removed. Multer's `fileSize` limit is intentionally unset, so AssetFlow itself does not impose a fixed file-size cap and accepts one model file per request. Render, the network, available server memory, and Roblox can still enforce request-size, timeout, memory, or asset-size limits; very large uploads may fail even though AssetFlow has no 20 MB cap.
- Roblox API operations are asynchronous. AssetFlow waits up to about 90 seconds for completion. If it times out, the upload may still be processing; check Roblox before retrying.
- The Firebase auth token/legacy secret is sensitive. Store it only in Render's private Environment settings and never share it or commit it. If the token you pasted into chat is an active legacy database secret, rotate/revoke it in Firebase and use a fresh credential in Render.

## Repository layout

All website files are in the repository root. There is no `public/` folder.
