(function initNutriFactOfflineHelper() {
  var statusEl = document.getElementById('network-status');
  var retryBtn = document.getElementById('retry-btn');

  function updateStatus() {
    if (!statusEl) return;
    if (navigator.onLine) {
      statusEl.textContent = 'Connection restored';
    } else {
      statusEl.textContent = 'Offline mode active';
    }
  }

  if (retryBtn) {
    retryBtn.addEventListener('click', function () {
      if (navigator.onLine) {
        window.location.href = '/';
      } else {
        window.location.reload();
      }
    });
  }

  window.addEventListener('online', function () {
    updateStatus();
    setTimeout(function () {
      window.location.href = '/';
    }, 600);
  });

  window.addEventListener('offline', updateStatus);
  updateStatus();
})();
