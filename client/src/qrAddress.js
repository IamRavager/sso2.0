const checkInPath = /^\/check-in\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\/?$/i;

function isLoopback(host) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(host);
}

function isLocal(host) {
  return isLoopback(host) || /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)\d+(?:\.\d+)*$/.test(host);
}

export function attendanceUrl(code) {
  const localOrigin = import.meta.env.VITE_QR_ORIGIN;
  const origin = isLoopback(window.location.hostname) && localOrigin
    ? localOrigin
    : window.location.origin;
  return new URL(`/check-in/${code}`, origin).href;
}

export function attendancePath(text, origin) {
  try {
    const url = new URL(text);
    const current = new URL(origin);
    const localAlias = url.protocol === current.protocol && url.port === current.port &&
      isLocal(url.hostname) && isLocal(current.hostname);
    // Переходим по пути на открытом сайте, даже если код выдан с другого локального адреса.
    if ((url.origin === current.origin || localAlias) && checkInPath.test(url.pathname)) return url.pathname;
  } catch {
    // QR-код может содержать обычный текст.
  }
  return null;
}
