const $ = (id) => document.getElementById(id);

let scannedAssets = [];

function credentials() {
  return {
    apiKey: $("apiKey").value.trim(),
    userId: $("userId").value.trim(),
    universeId: $("universeId").value.trim()
  };
}

function showToast(message, isError = false) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 3500);
}

function setBusy(button, busy, label) {
  button.disabled = busy;
  if (busy) {
    button.dataset.oldText = button.textContent;
    button.textContent = label;
  } else {
    button.textContent = button.dataset.oldText || label;
  }
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

function renderAssets(assets) {
  const list = $("assetList");
  list.replaceChildren();

  if (!assets.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "No audio or animation assets were found in the returned inventory.";
    list.append(empty);
    return;
  }

  assets.slice(0, 100).forEach(asset => {
    const row = document.createElement("div");
    row.className = "asset-row";

    const name = document.createElement("span");
    name.textContent = `Asset ${asset.assetId}`;

    const type = document.createElement("span");
    type.className = `type ${asset.assetType.toLowerCase()}`;
    type.textContent = asset.assetType;

    row.append(name, type);
    list.append(row);
  });

  if (assets.length > 100) {
    const more = document.createElement("div");
    more.className = "more";
    more.textContent = `And ${assets.length - 100} more assets…`;
    list.append(more);
  }
}

$("scanBtn").addEventListener("click", async () => {
  const data = credentials();
  if (!data.apiKey || !data.userId) return showToast("Enter your API key and asset owner's User ID.", true);

  setBusy($("scanBtn"), true, "Scanning…");
  $("grantBtn").disabled = true;
  $("grantResult").classList.add("hidden");

  try {
    const result = await postJson("/api/scan", { apiKey: data.apiKey, userId: data.userId });
    scannedAssets = result.assets || [];

    $("results").classList.remove("hidden");
    $("totalCount").textContent = result.total ?? scannedAssets.length;
    $("audioCount").textContent = result.audioCount ?? 0;
    $("animationCount").textContent = result.animationCount ?? 0;
    $("previewCount").textContent = `${scannedAssets.length} ITEMS`;
    $("scanStatus").textContent = "SCAN COMPLETE";
    $("scanStatus").classList.add("good");
    renderAssets(scannedAssets);

    $("grantBtn").disabled = scannedAssets.length === 0 || !data.universeId;
    showToast(`Scan complete: ${scannedAssets.length} matching assets found.`);
  } catch (error) {
    scannedAssets = [];
    showToast(error.message, true);
  } finally {
    setBusy($("scanBtn"), false, "Scan inventory");
  }
});

$("grantBtn").addEventListener("click", async () => {
  const data = credentials();
  if (!data.apiKey || !data.userId || !data.universeId) {
    return showToast("Enter the API key, User ID, and Universe ID.", true);
  }
  if (!scannedAssets.length) return showToast("Scan the inventory first.", true);

  const approved = window.confirm(
    `Grant the experience (Universe ID ${data.universeId}) permission to use ${scannedAssets.length} audio and animation assets belonging to User ID ${data.userId}?\n\nThis changes asset permissions in Roblox.`
  );
  if (!approved) return;

  setBusy($("grantBtn"), true, "Granting…");
  $("scanBtn").disabled = true;
  $("grantResult").classList.add("hidden");

  try {
    const result = await postJson("/api/grant-all", {
      apiKey: data.apiKey,
      userId: data.userId,
      universeId: data.universeId,
      confirm: true
    });

    const box = $("grantResult");
    box.classList.remove("hidden");
    box.textContent = `Finished. ${result.granted ?? 0} granted, ${result.failed ?? 0} failed, out of ${result.total ?? 0} matching assets.`;
    if (result.errors?.length) {
      const detail = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "View errors";
      const pre = document.createElement("pre");
      pre.textContent = JSON.stringify(result.errors, null, 2);
      detail.append(summary, pre);
      box.append(detail);
    }
    showToast("Permission request finished.");
  } catch (error) {
    showToast(error.message, true);
  } finally {
    setBusy($("grantBtn"), false, "Grant permissions ↗");
    $("scanBtn").disabled = false;
    $("grantBtn").disabled = scannedAssets.length === 0;
  }
});

["apiKey", "userId", "universeId"].forEach(id => {
  $(id).addEventListener("input", () => {
    if (id === "universeId") $("grantBtn").disabled = !scannedAssets.length || !/^\d+$/.test($(id).value.trim());
  });
});
