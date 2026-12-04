const $ = (id) => document.getElementById(id);
let mode = "create";
let currentOperation = "";
let currentKey = "";

document.querySelectorAll(".mode").forEach(button => {
  button.addEventListener("click", () => {
    mode = button.dataset.mode;
    document.querySelectorAll(".mode").forEach(b => b.classList.toggle("active", b === button));
    $("assetIdGroup").classList.toggle("hidden", mode !== "rewrite");
    $("newFields").classList.toggle("hidden", mode !== "create");
    $("assetId").required = mode === "rewrite";
    $("displayName").required = mode === "create";
    $("submitText").textContent = mode === "create" ? "Create new asset" : "Rewrite existing asset";
    $("result").classList.add("hidden");
  });
});

$("creatorType").addEventListener("change", () => {
  const group = $("creatorType").value === "group";
  $("creatorIdLabel").textContent = group ? "Roblox group ID" : "Roblox user ID";
  $("creatorId").placeholder = group ? "Group numeric ID" : "Your numeric user ID";
});

$("toggleKey").addEventListener("click", () => {
  const input = $("apiKey");
  input.type = input.type === "password" ? "text" : "password";
  $("toggleKey").textContent = input.type === "password" ? "SHOW" : "HIDE";
});

$("file").addEventListener("change", () => {
  const file = $("file").files[0];
  $("fileInfo").classList.toggle("hidden", !file);
  if (file) $("fileInfo").textContent = `${file.name} · ${(file.size / 1024 / 1024).toFixed(2)} MB`;
});

function showResult(title, message, details = "") {
  $("result").classList.remove("hidden");
  $("resultTitle").textContent = title;
  $("resultMessage").textContent = message;
  $("resultDetails").textContent = details;
}

$("uploadForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const file = $("file").files[0];
  if (!file) return;
  const form = new FormData();
  form.append("apiKey", $("apiKey").value);
  form.append("mode", mode);
  form.append("assetId", $("assetId").value);
  form.append("displayName", $("displayName").value);
  form.append("description", $("description").value);
  form.append("creatorType", $("creatorType").value);
  form.append("creatorId", $("creatorId").value);
  form.append("file", file);

  currentKey = $("apiKey").value;
  $("submitBtn").disabled = true;
  $("submitText").textContent = "Sending to Roblox...";
  $("checkStatus").classList.add("hidden");
  showResult("Uploading", "Sending your model to Roblox Open Cloud...");
  try {
    const response = await fetch("/api/upload", { method: "POST", body: form });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Upload failed.");
    currentOperation = data.path || "";
    showResult("Roblox accepted the request", data.message || "Upload request accepted.", JSON.stringify(data, null, 2));
    if (currentOperation.startsWith("operations/")) $("checkStatus").classList.remove("hidden");
  } catch (error) {
    showResult("Upload failed", error.message);
  } finally {
    $("submitBtn").disabled = false;
    $("submitText").textContent = mode === "create" ? "Create new asset" : "Rewrite existing asset";
  }
});

$("checkStatus").addEventListener("click", async () => {
  $("checkStatus").disabled = true;
  $("checkStatus").textContent = "Checking...";
  try {
    const response = await fetch("/api/operation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey: currentKey, operationPath: currentOperation })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || data.error || "Could not check status.");
    const details = JSON.stringify(data, null, 2);
    if (data.done && data.response?.assetId) {
      showResult("Upload complete", `Roblox finished processing. Asset ID: ${data.response.assetId}`, details);
    } else if (data.done && data.error) {
      showResult("Roblox could not complete the upload", data.error.message || "The operation failed.", details);
    } else {
      showResult("Still processing", "Roblox is still processing this upload. Check again in a moment.", details);
    }
  } catch (error) {
    showResult("Status check failed", error.message);
  } finally {
    $("checkStatus").disabled = false;
    $("checkStatus").textContent = "Check upload status ↻";
  }
});