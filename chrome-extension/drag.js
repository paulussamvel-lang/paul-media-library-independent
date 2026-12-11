(() => {
  if (globalThis.paulDragInstalled) return;
  globalThis.paulDragInstalled = true;

  const threshold = 12;
  let gesture;
  let suppressClick = false;
  let enabled = false;

  watchPaulCapture(value => {
    enabled = value;
    if (!value) gesture = undefined;
  }).catch(() => {});

  function available(event) {
    return enabled && globalThis.chrome?.runtime?.id && event.isTrusted;
  }

  function moved(event, start) {
    return Math.hypot(event.clientX - start.x, event.clientY - start.y) >= threshold;
  }

  function backgroundAddress(element) {
    // CSSOM quotes URL values, including URLs containing parentheses.
    const match = getComputedStyle(element).backgroundImage.match(/url\("([^"]+)"\)/i);
    if (!match) return '';
    try {
      const url = new URL(match[1], document.baseURI);
      return ['https:', 'http:', 'data:', 'blob:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  }

  function imageAt(event) {
    const path = event.composedPath().filter(element => element instanceof HTMLElement);
    const image = path.find(element => element instanceof HTMLImageElement);
    if (image) return image.currentSrc || image.src;
    const target = path[0];
    if (!target || target.closest('button, input, select, textarea, [role="button"], [contenteditable], video, audio')) return '';

    const link = target.closest('a');
    if (link) {
      // Some cards put a link's overlay above its own cover image.
      const cover = document.elementsFromPoint(event.clientX, event.clientY)
        .find(element => element instanceof HTMLImageElement && link.contains(element));
      if (cover) return cover.currentSrc || cover.src;
    }
    for (const element of path) {
      if (element === document.body || element === document.documentElement) break;
      const address = backgroundAddress(element);
      if (address) return address;
      if (element === link) break;
    }
    // Bing's homepage puts a transparent feed container over its wallpaper.
    if (!link && /(^|\.)bing\.com$/i.test(location.hostname) && location.pathname === '/') {
      const backdrop = document.elementsFromPoint(event.clientX, event.clientY)
        .find(element => element.id === 'img_cont' || element.id === 'hp_top_cover');
      if (backdrop) return backgroundAddress(backdrop);
    }
    return '';
  }

  async function sendCapture(address) {
    const payload = { type: 'paul:drag-capture', kind: 'image', imageUrl: address };
    if (address.startsWith('blob:')) {
      // A blob URL is readable in its originating page, not in the popup.
      try {
        const response = await fetch(address, { signal: AbortSignal.timeout(5000) });
        const limit = 1_450_000; // Keep the base64 message within the worker's image limit.
        if (!response.ok || Number(response.headers.get('Content-Length')) > limit) throw new Error();
        const image = await response.blob();
        if (!image.type.startsWith('image/') || image.size > limit) throw new Error();
        payload.imageUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(image);
        });
      } catch {
        payload.imageUrl = '';
        payload.error = '读不到这张网页临时图片，或图片超过扩展可暂存的大小。';
      }
    }
    await chrome.runtime.sendMessage(payload);
  }

  window.addEventListener('pointerdown', (event) => {
    gesture = undefined;
    suppressClick = false;
    if (!available(event) || event.pointerType !== 'mouse' || event.shiftKey || event.ctrlKey) return;
    if (event.button !== 0) return;
    const url = imageAt(event);
    if (url) gesture = { url, id: event.pointerId, x: event.clientX, y: event.clientY };
  }, true);

  window.addEventListener('dragstart', (event) => {
    if (available(event) && gesture) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  window.addEventListener('pointerup', (event) => {
    if (!gesture || event.pointerId !== gesture.id || event.button !== 0) return;
    const start = gesture;
    gesture = undefined;
    if (!available(event) || !moved(event, start) || !start.url) return;
    suppressClick = true;
    event.preventDefault();
    event.stopImmediatePropagation();
    sendCapture(start.url).catch(() => {});
  }, true);

  window.addEventListener('click', (event) => {
    if (!suppressClick || !available(event)) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  window.addEventListener('pointercancel', () => { gesture = undefined; }, true);
  // Blurring a focused form control on pointerdown does not end a drag.
  window.addEventListener('blur', () => { gesture = undefined; });
})();
