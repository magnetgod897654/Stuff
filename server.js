const express = require('express');
const multer = require('multer');
const path = require('path');

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 }
});
const PORT = process.env.PORT || 3000;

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
    if (mode === 'create' && (!displayName || !/^\d+$/.test(creatorId || ''))) return res.status(400).json({ error: 'Asset name and numeric creator user ID are required.' });
    if (mode === 'update' && (!/^\d+$/.test(assetId || '') || !file.originalname.toLowerCase().endsWith('.fbx'))) return res.status(400).json({ error: 'A numeric asset ID and FBX file are required for replacement.' });

    const ext = path.extname(file.originalname).toLowerCase();
    const mimeTypes = {
      '.fbx': 'application/octet-stream', '.glb': 'model/gltf-binary',
      '.gltf': 'model/gltf+json', '.rbxm': 'application/octet-stream', '.rbxmx': 'application/xml'
    };
    if (mode === 'create' && !mimeTypes[ext]) return res.status(400).json({ error: 'Unsupported file type.' });

    const requestMetadata = mode === 'create'
      ? { assetType: 'Model', displayName: displayName.slice(0, 50), description: (description || '').slice(0, 1000), creationContext: { creator: { userId: creatorId } } }
      : { assetType: 'Model' };

    const form = new FormData();
    form.append('request', new Blob([JSON.stringify(requestMetadata)], { type: 'application/json' }));
    form.append('fileContent', new Blob([file.buffer], { type: mimeTypes[ext] || 'application/octet-stream' }), file.originalname);

    const endpoint = mode === 'create'
      ? 'https://apis.roblox.com/assets/v1/assets'
      : `https://apis.roblox.com/assets/v1/assets/${encodeURIComponent(assetId)}`;
    const upstream = await fetch(endpoint, {
      method: mode === 'create' ? 'POST' : 'PATCH',
      headers: { 'x-api-key': apiKey },
      body: form
    });
    const raw = await upstream.text();
    let data;
    try { data = raw ? JSON.parse(raw) : {}; } catch { data = { raw }; }
    if (!upstream.ok) {
      const message = data.error?.message || data.message || `Roblox API returned ${upstream.status}.`;
      return res.status(upstream.status).json({ error: message, details: data });
    }
    return res.json({ message: mode === 'create' ? 'Asset creation request submitted to Roblox.' : 'Asset update request submitted to Roblox.', data });
  } catch (error) {
    if (error instanceof multer.MulterError) return res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'File exceeds the 20 MB limit.' : error.message });
    console.error('AssetFlow request failed:', error.message);
    return res.status(500).json({ error: 'The server could not complete the request. Check the server logs for details.' });
  }
});

app.listen(PORT, () => console.log(`AssetFlow running on port ${PORT}`));
