import express from "express";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 }
});

app.use(express.static(__dirname));
app.use(express.json({ limit: "20kb" }));

const modelTypes = {
  ".fbx": "model/fbx",
  ".gltf": "model/gltf+json",
  ".glb": "model/gltf-binary",
  ".rbxm": "model/x-rbxm",
  ".rbxmx": "model/x-rbxm"
};

function jsonError(res, status, message) {
  return res.status(status).json({ error: message });
}

app.post("/api/upload", upload.single("file"), async (req, res) => {
  try {
    const apiKey = String(req.body.apiKey || "").trim();
    const mode = String(req.body.mode || "");
    const assetId = String(req.body.assetId || "").trim();
    const displayName = String(req.body.displayName || "").trim();
    const description = String(req.body.description || "");
    const creatorId = String(req.body.creatorId || "").trim();
    const creatorType = req.body.creatorType === "group" ? "groupId" : "userId";

    if (!apiKey) return jsonError(res, 400, "Enter your Roblox Open Cloud API key.");
    if (!req.file) return jsonError(res, 400, "Choose a file to upload.");
    if (!creatorId || !/^\d+$/.test(creatorId)) {
      return jsonError(res, 400, "Enter a valid numeric Roblox user or group ID.");
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    const contentType = modelTypes[ext];
    if (!contentType) {
      return jsonError(res, 400, "Unsupported model file. Use .fbx, .gltf, .glb, .rbxm, or .rbxmx.");
    }

    let endpoint;
    let requestData;

    if (mode === "create") {
      if (!displayName) return jsonError(res, 400, "Enter a name for the new asset.");
      requestData = {
        assetType: "Model",
        displayName,
        description,
        creationContext: { creator: { [creatorType]: creatorId } }
      };
      endpoint = "https://apis.roblox.com/assets/v1/assets";
    } else if (mode === "rewrite") {
      if (!/^\d+$/.test(assetId)) return jsonError(res, 400, "Enter a valid existing asset ID.");
      if (ext !== ".fbx") {
        return jsonError(res, 400, "Roblox currently documents existing model-content updates for .fbx files only. Use an .fbx file to rewrite an asset.");
      }
      requestData = {
        assetType: "Model",
        assetId,
        creationContext: { creator: { [creatorType]: creatorId } }
      };
      endpoint = `https://apis.roblox.com/assets/v1/assets/${encodeURIComponent(assetId)}`;
    } else {
      return jsonError(res, 400, "Choose Create New or Rewrite Existing.");
    }

    const form = new FormData();
    form.append("request", new Blob([JSON.stringify(requestData)], { type: "application/json" }));
    form.append("fileContent", new Blob([req.file.buffer], { type: contentType }), req.file.originalname);

    const response = await fetch(endpoint, {
      method: mode === "create" ? "POST" : "PATCH",
      headers: { "x-api-key": apiKey },
      body: form
    });

    const bodyText = await response.text();
    let data;
    try { data = JSON.parse(bodyText); } catch { data = { message: bodyText }; }

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.message || data.error?.message || `Roblox returned HTTP ${response.status}.`,
        details: data
      });
    }

    res.json({ ...data, message: "Roblox accepted the upload. Check the operation status to confirm it finishes." });
  } catch (error) {
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      return jsonError(res, 413, "The file is larger than the 20 MB limit.");
    }
    console.error("Upload error:", error.message);
    res.status(500).json({ error: "The upload could not be completed. Check the server console for details." });
  }
});

app.post("/api/operation", async (req, res) => {
  try {
    const apiKey = String(req.body.apiKey || "").trim();
    const operationPath = String(req.body.operationPath || "").trim();
    if (!apiKey) return jsonError(res, 400, "API key is required.");
    const match = operationPath.match(/^operations\/([A-Za-z0-9_-]+)$/);
    if (!match) return jsonError(res, 400, "Invalid operation path.");

    const response = await fetch(
      `https://apis.roblox.com/assets/v1/operations/${encodeURIComponent(match[1])}`,
      { headers: { "x-api-key": apiKey } }
    );
    const text = await response.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { message: text }; }
    res.status(response.status).json(data);
  } catch (error) {
    console.error("Operation check error:", error.message);
    res.status(500).json({ error: "Could not check the operation status." });
  }
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Roblox Asset Uploader running at http://localhost:${port}`));
