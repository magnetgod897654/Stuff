const express = require('express');
const multer = require('multer');
const path = require('path');
const admin = require('firebase-admin');

const app = express();
// No application-level file-size cap. Multer's fileSize limit is intentionally
// left unset (its default is Infinity); only one file is accepted per upload.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1 }
});
const PORT = process.env.PORT || 3000;
let firebaseDatabase;

// Firebase Realtime Database target. Firebase credentials are used only by
// this backend file and are never sent to the browser.
const DEFAULT_FIREBASE_DATABASE_URL = 'https://pbeautoupload-default-rtdb.firebaseio.com';
// Private server-side fallback for this single-user deployment. Never move this
// value into index.html or app.js; those files are delivered to visitors.
const DEFAULT_FIREBASE_DATABASE_AUTH_TOKEN = 'Ngm1luHKFnGegzdOGNHBrPG9O9eGFhkuCEwH9WVr';

function getFirebaseWriter() {
  const databaseURL = (process.env.FIREBASE_DATABASE_URL || DEFAULT_FIREBASE_DATABASE_URL).replace(/\/$/, '');
  const authToken = process.env.FIREBASE_DATABASE_AUTH_TOKEN || DEFAULT_FIREBASE_DATABASE_AUTH_TOKEN;
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  // Prefer the Firebase Admin SDK when a service account is configured.
  if (serviceAccountJson) {
    if (!firebaseDatabase) {
      let serviceAccount;
      try {
        serviceAccount = JSON.parse(serviceAccountJson);
      } catch {
        throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.');
      }
      const firebaseApp = admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        databaseURL
      }, 'assetflow');
      firebaseDatabase = admin.database(firebaseApp);
    }
    return async (value) => firebaseDatabase.ref('mmid').set(value);
  }

  // Use the server-side Firebase auth token/legacy secret. Never place it in frontend code.
  if (authToken) {
    return async (value) => {
      const response = await fetch(`${databaseURL}/mmid.json?auth=${encodeURIComponent(authToken)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(value)
      });
      const result = await readJson(response);
      if (!response.ok) {
        throw new Error(result.error || `Firebase returned HTTP ${response.status}.`);
      }
    };
  }

  throw new Error('Firebase is not configured. Add FIREBASE_DATABASE_AUTH_TOKEN (recommended for this setup) or FIREBASE_SERVICE_ACCOUNT_JSON in Render Environment settings.');
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function readJson(response) {
  const raw = await response.text();
  try { return raw ? JSON.parse(raw) : {}; }
  catch { return { raw }; }
}

function getAssetId(asset) {
  if (asset?.assetId !== undefined && asset?.assetId !== null) {
    const id = String(asset.assetId);
    if (/^\d+$/.test(id)) return id;
  }
  const match = String(asset?.path || '').match(/(?:^|\/)assets\/(\d+)(?:$|\/)/);
  return match ? match[1] : null;
}

// Roblox returns an operation path first. Poll until the upload/update is
// complete so Firebase never receives an operation ID instead of an asset ID.
async function waitForRobloxOperation(initialData, apiKey, existingAssetId) {
  let operation = initialData;
  if (operation.done !== true) {
    const operationPath = operation.path || operation.name;
    const operationId = String(operationPath || '').split('/').filter(Boolean).pop();
    if (!operationId) {
      throw new Error('Roblox accepted the request but did not return an operation ID. No Firebase value was changed.');
    }

    let completed = false;
    for (let attempt = 0; attempt < 45; attempt += 1) {
      await delay(2000);
      const statusResponse = await fetch(`https://apis.roblox.com/assets/v1/operations/${encodeURIComponent(operationId)}`, {
        headers: { 'x-api-key': apiKey }
      });
      const statusData = await readJson(statusResponse);
      if (!statusResponse.ok) {
        throw new Error(statusData.error?.message || statusData.message || `Could not check Roblox upload status (${statusResponse.status}).`);
      }
      operation = statusData;
      if (operation.done === true) {
        completed = true;
        break;
      }
    }
    if (!completed) {
      throw new Error('Roblox is still processing this upload. Try again later; Firebase was not changed.');
    }
  }

  if (operation.error) {
    throw new Error(operation.error.message || 'Roblox reported that the asset operation failed.');
  }

  const asset = operation.response || operation;
  const assetId = getAssetId(asset) || (existingAssetId && /^\d+$/.test(existingAssetId) ? existingAssetId : null);
  if (!assetId) {
    throw new Error('Roblox finished the operation but no asset ID was found. Firebase was not changed.');
  }
  return { assetId, operation };
}

// Serve only the intended frontend files from the repository root.
app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/style.css', (_req, res) => res.sendFile(path.join(__dirname, 'style.css')));
app.get('/app.js', (_req, res) => res.sendFile(path.join(__dirname, 'app.js')));

app.post('/api/assets', upload.single('file'), async (req, res) => {
  try {
    const { apiKey, mode, displayName, creatorId, description, assetId } = req.body;
    const file = req.file;
    if (!apiKey || !file) return res.status(400).json({ error: 'API key and model file are required.' });
    if (!['create', 'update'].includes(mode)) return res.status(400).json({ error: 'Invalid operation.' });
    if (mode === 'create' && (!displayName || !/^\d+$/.test(creatorId || ''))) {
      return res.status(400).json({ error: 'Asset name and numeric creator user ID are required.' });
    }
    if (mode === 'update' && (!/^\d+$/.test(assetId || '') || !file.originalname.toLowerCase().endsWith('.fbx'))) {
      return res.status(400).json({ error: 'A numeric asset ID and FBX file are required for replacement.' });
    }

    // Fail before contacting Roblox if Firebase is not ready. This avoids
    // successfully uploading a new module without updating /mmid.
    let writeMmid;
    try { writeMmid = getFirebaseWriter(); }
    catch (error) { return res.status(503).json({ error: error.message }); }

    const ext = path.extname(file.originalname).toLowerCase();
    const mimeTypes = {
      '.fbx': 'model/fbx', '.glb': 'model/gltf-binary',
      '.gltf': 'model/gltf+json', '.rbxm': 'model/x-rbxm', '.rbxmx': 'model/x-rbxm'
    };
    if (!mimeTypes[ext]) return res.status(400).json({ error: 'Unsupported file type.' });

    const requestMetadata = mode === 'create'
      ? { assetType: 'Model', displayName: displayName.slice(0, 50), description: (description || '').slice(0, 1000), creationContext: { creator: { userId: creatorId } } }
      : { assetType: 'Model', assetId: Number(assetId) };

    const form = new FormData();
    form.append('request', new Blob([JSON.stringify(requestMetadata)], { type: 'application/json' }));
    form.append('fileContent', new Blob([file.buffer], { type: mimeTypes[ext] }), file.originalname);

    const endpoint = mode === 'create'
      ? 'https://apis.roblox.com/assets/v1/assets'
      : `https://apis.roblox.com/assets/v1/assets/${encodeURIComponent(assetId)}`;
    const upstream = await fetch(endpoint, {
      method: mode === 'create' ? 'POST' : 'PATCH',
      headers: { 'x-api-key': apiKey },
      body: form
    });
    const data = await readJson(upstream);
    if (!upstream.ok) {
      const message = data.error?.message || data.message || `Roblox API returned ${upstream.status}.`;
      return res.status(upstream.status).json({ error: message, details: data });
    }

    let completed;
    try {
      completed = await waitForRobloxOperation(data, apiKey, mode === 'update' ? assetId : null);
    } catch (error) {
      return res.status(502).json({ error: error.message, operation: data });
    }

    // Always overwrite the single root value. A fresh create replaces the old
    // mmid; an update writes the same existing ID back after success.
    try {
      const numericAssetId = Number(completed.assetId);
      const value = Number.isSafeInteger(numericAssetId) ? numericAssetId : completed.assetId;
      await writeMmid(value);
    } catch (error) {
      console.error('Firebase mmid update failed:', error.message);
      return res.status(502).json({
        error: 'Roblox upload succeeded, but Firebase could not be updated. The previous mmid value was left unchanged.',
        assetId: completed.assetId
      });
    }

    return res.json({
      message: `Roblox upload completed. Firebase /mmid has been set to ${completed.assetId}.`,
      assetId: completed.assetId,
      firebasePath: '/mmid'
    });
  } catch (error) {
    if (error instanceof multer.MulterError) return res.status(400).json({ error: error.message });
    console.error('AssetFlow request failed:', error.message);
    return res.status(500).json({ error: 'The server could not complete the request. Check the server logs for details.' });
  }
});

app.listen(PORT, () => console.log(`AssetFlow running on port ${PORT}`));
