const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(__dirname));

const INVENTORY_URL = "https://apis.roblox.com/cloud/v2/users";
const PERMISSIONS_URL = "https://apis.roblox.com/asset-permissions-api/v1/assets/permissions";

function validId(value) {
  return /^\d+$/.test(String(value || ""));
}

function getApiKey(req) {
  return String(req.body?.apiKey || "").trim();
}

async function robloxRequest(url, apiKey, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      "x-api-key": apiKey,
      ...(options.headers || {})
    }
  });

  const raw = await response.text();
  let data;
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    data = { raw };
  }

  if (!response.ok) {
    const message = data?.message || data?.error || `Roblox API returned HTTP ${response.status}`;
    throw new Error(message);
  }
  return data;
}

async function getAllInventory(userId, apiKey) {
  const all = [];
  let pageToken = "";

  for (let page = 0; page < 1000; page++) {
    const params = new URLSearchParams({ maxPageSize: "100" });
    if (pageToken) params.set("pageToken", pageToken);

    const url = `${INVENTORY_URL}/${userId}/inventory-items?${params.toString()}`;
    const data = await robloxRequest(url, apiKey);

    const items = Array.isArray(data.inventoryItems) ? data.inventoryItems : [];
    all.push(...items);

    pageToken = data.nextPageToken || "";
    if (!pageToken || items.length === 0) break;
  }

  return all;
}

function extractAudioAndAnimations(items) {
  const found = new Map();

  for (const item of items) {
    const details = item.assetDetails || item.inventoryItemAssetDetails || {};
    const assetId = details.assetId || item.assetId;
    const type = String(details.inventoryItemAssetType || item.inventoryItemAssetType || "").toUpperCase();

    if (!assetId || !validId(assetId)) continue;

    let assetType = null;
    if (type.includes("AUDIO")) assetType = "Audio";
    if (type.includes("ANIMATION")) assetType = "Animation";

    if (assetType) found.set(String(assetId), { assetId: String(assetId), assetType });
  }

  return [...found.values()];
}

app.post("/api/scan", async (req, res) => {
  try {
    const apiKey = getApiKey(req);
    const { userId } = req.body || {};

    if (!apiKey) return res.status(400).json({ error: "Enter your Roblox API key." });
    if (!validId(userId)) return res.status(400).json({ error: "Enter a numeric Roblox user ID." });

    const inventory = await getAllInventory(userId, apiKey);
    const assets = extractAudioAndAnimations(inventory);

    res.json({
      userId: String(userId),
      scannedInventoryItems: inventory.length,
      total: assets.length,
      audioCount: assets.filter(a => a.assetType === "Audio").length,
      animationCount: assets.filter(a => a.assetType === "Animation").length,
      assets
    });
  } catch (error) {
    res.status(502).json({ error: error.message || "Could not scan the Roblox inventory." });
  }
});

app.post("/api/grant-all", async (req, res) => {
  try {
    const apiKey = getApiKey(req);
    const { userId, universeId, confirm } = req.body || {};

    if (!apiKey) return res.status(400).json({ error: "Enter your Roblox API key." });
    if (!validId(userId)) return res.status(400).json({ error: "Enter a numeric Roblox user ID." });
    if (!validId(universeId)) return res.status(400).json({ error: "Enter a numeric Roblox Universe ID." });
    if (confirm !== true) return res.status(400).json({ error: "Confirm the permission change first." });

    const inventory = await getAllInventory(userId, apiKey);
    const assets = extractAudioAndAnimations(inventory);

    if (assets.length === 0) {
      return res.json({ total: 0, granted: 0, failed: 0, message: "No audio or animation assets were found in this user's returned inventory." });
    }

    let granted = 0;
    const errors = [];
    const batchSize = 50;

    for (let i = 0; i < assets.length; i += batchSize) {
      const batch = assets.slice(i, i + batchSize);
      try {
        const result = await robloxRequest(PERMISSIONS_URL, apiKey, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subjectType: "Universe",
            subjectId: String(universeId),
            action: "Use",
            requests: batch.map(asset => ({ assetId: Number(asset.assetId) }))
          })
        });

        const succeeded = Array.isArray(result.successAssetIds) ? result.successAssetIds.length : batch.length;
        granted += succeeded;

        if (Array.isArray(result.errors)) {
          for (const item of result.errors) errors.push(item);
        }
      } catch (error) {
        errors.push({ assetIds: batch.map(a => a.assetId), message: error.message });
      }

      if (i + batchSize < assets.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    res.json({
      total: assets.length,
      granted,
      failed: Math.max(0, assets.length - granted),
      errors
    });
  } catch (error) {
    res.status(502).json({ error: error.message || "Could not grant asset permissions." });
  }
});

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "index.html")));

app.listen(PORT, () => {
  console.log(`AssetFlow running on port ${PORT}`);
});
