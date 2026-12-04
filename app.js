const $ = (id) => document.getElementById(id);
let mode = 'create';

document.querySelectorAll('.mode-card').forEach((button) => {
  button.addEventListener('click', () => {
    mode = button.dataset.mode;
    document.querySelectorAll('.mode-card').forEach((item) => item.classList.toggle('selected', item === button));
    $('createFields').hidden = mode !== 'create';
    $('updateFields').hidden = mode !== 'update';
    $('displayName').required = mode === 'create';
    $('creatorId').required = mode === 'create';
    $('assetId').required = mode === 'update';
    $('fileTitle').textContent = 'Choose a model file';
    $('fileMeta').textContent = mode === 'update' ? 'Existing asset replacement: FBX only (Roblox API restriction)' : 'New asset: FBX, GLB, GLTF, RBXM, or RBXMX · saves the completed asset ID to Firebase /mmid';
    $('assetFile').value = '';
    // iOS Files may grey out .rbxm/.rbxmx when a narrow accept filter is used.
    // Let the picker show all files; the server still validates supported extensions.
    $('assetFile').accept = '*/*';
    $('result').hidden = true;
  });
});

$('toggleKey').addEventListener('click', () => {
  const input = $('apiKey');
  input.type = input.type === 'password' ? 'text' : 'password';
  $('toggleKey').textContent = input.type === 'password' ? 'Show' : 'Hide';
});

$('assetFile').addEventListener('change', () => {
  const file = $('assetFile').files[0];
  $('fileTitle').textContent = file ? file.name : 'Choose a model file';
  $('fileMeta').textContent = file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : 'No 20 MB app limit; host, network, and Roblox limits still apply';
});

$('uploadForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const file = $('assetFile').files[0];
  const apiKey = $('apiKey').value.trim();
  const result = $('result');
  const button = $('submitButton');
  if (!apiKey) return show('Enter your Roblox Open Cloud API key.', false);
  if (!file) return show('Choose a model file first.', false);
  if (mode === 'update' && !file.name.toLowerCase().endsWith('.fbx')) return show('Existing asset replacement currently accepts FBX files only.', false);
  if (mode === 'create' && !/^\d+$/.test($('creatorId').value.trim())) return show('Enter a numeric Roblox creator user ID.', false);
  if (mode === 'update' && !/^\d+$/.test($('assetId').value.trim())) return show('Enter a numeric Roblox asset ID.', false);

  const data = new FormData();
  data.append('apiKey', apiKey);
  data.append('mode', mode);
  data.append('file', file);
  if (mode === 'create') {
    data.append('displayName', $('displayName').value.trim());
    data.append('creatorId', $('creatorId').value.trim());
    data.append('description', $('description').value.trim());
  } else {
    data.append('assetId', $('assetId').value.trim());
  }

  button.disabled = true;
  button.textContent = 'Uploading…';
  result.hidden = true;
  try {
    const response = await fetch('/api/assets', { method: 'POST', body: data });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `Upload failed (${response.status}).`);
    show(payload.message || 'Roblox accepted the request.', true);
  } catch (error) {
    show(error.message || 'Something went wrong.', false);
  } finally {
    button.disabled = false;
    button.innerHTML = 'Upload asset <span>→</span>';
  }
});

function show(message, success) {
  const result = $('result');
  result.textContent = message;
  result.className = `result ${success ? 'success' : 'error'}`;
  result.hidden = false;
}
