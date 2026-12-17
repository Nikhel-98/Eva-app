(() => {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  const showUpdate = registration => {
    if (document.getElementById('eva-update-notice')) return;
    const notice = document.createElement('div');
    notice.id = 'eva-update-notice';
    notice.className = 'update-notice';
    notice.setAttribute('role', 'status');
    notice.innerHTML = '<span>A new Eva version is ready.</span><button type="button">Reload to update</button>';
    notice.querySelector('button').addEventListener('click', () => {
      const waiting = registration.waiting;
      if (waiting) waiting.postMessage({ type: 'SKIP_WAITING' });
    });
    document.body.appendChild(notice);
  };
  navigator.serviceWorker.register('./sw.js').then(registration => {
    if (registration.waiting && navigator.serviceWorker.controller) showUpdate(registration);
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdate(registration);
      });
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
  }).catch(() => {});
})();
