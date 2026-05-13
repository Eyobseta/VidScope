// options.js - Settings page for VidScope

document.addEventListener('DOMContentLoaded', () => {
  const apiKeyInput = document.getElementById('apiKey');
  const saveBtn = document.getElementById('saveBtn');
  const statusDiv = document.getElementById('status');
  const resetLink = document.getElementById('resetLink');

  // Load existing key
  chrome.storage.local.get('apiKey', (data) => {
    if (data.apiKey) {
      apiKeyInput.value = data.apiKey;
      showStatus('✓ Using your custom API key', 'success');
    }
  });

  function showStatus(msg, type) {
    statusDiv.textContent = msg;
    statusDiv.className = `status ${type}`;
    setTimeout(() => {
      if (statusDiv.className === `status ${type}`) {
        statusDiv.textContent = '';
        statusDiv.className = '';
      }
    }, 3000);
  }

  saveBtn.addEventListener('click', () => {
    const key = apiKeyInput.value.trim();
    
    // If empty, remove custom key (use default)
    if (!key) {
      chrome.storage.local.remove('apiKey', () => {
        showStatus('✓ Reset to default API key', 'success');
        apiKeyInput.value = '';
      });
      return;
    }
    
    // Validate key format
    if (!key.startsWith('AIza')) {
      showStatus('⚠️ Key should start with "AIza" - double check your key', 'error');
      return;
    }
    
    chrome.storage.local.set({ apiKey: key }, () => {
      showStatus('✓ Custom API key saved successfully!', 'success');
    });
  });

  resetLink.addEventListener('click', (e) => {
    e.preventDefault();
    chrome.storage.local.remove('apiKey', () => {
      apiKeyInput.value = '';
      showStatus('✓ Reset to default API key', 'success');
    });
  });
});