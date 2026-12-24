import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus } from 'lucide-react';
import jsQR from 'jsqr';
import { Dialog } from './Dialogs.jsx';
const checkInPath = /^\/check-in\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\/?$/i;

function attendancePath(text, origin) {
  try {
    const url = new URL(text);
    return url.origin === origin && checkInPath.test(url.pathname) ? url.pathname : null;
  } catch {
    return null;
  }
}

function readQr(context, source, width, height, maxSize) {
  const scale = Math.min(1, maxSize / Math.max(width, height));
  const canvas = context.canvas;
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'dontInvert' })?.data;
}

export default function QrScanner({ close }) {
  const video = useRef(null);
  const photo = useRef(null);
  const upload = useRef(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const canStream = window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia);

  useEffect(() => {
    if (!cameraOn) return;
    let closed = false;
    let stream;
    let timer;
    const preview = video.current;
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
        if (closed) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        preview.srcObject = stream;
        await preview.play();
        if (closed) return;
        setCameraReady(true);
        timer = setInterval(() => {
          if (!preview.videoWidth || preview.readyState < 2) return;
          const text = readQr(context, preview, preview.videoWidth, preview.videoHeight, 720);
          if (!text) return;
          const path = attendancePath(text, window.location.origin);
          if (path) {
            clearInterval(timer);
            stream.getTracks().forEach(track => track.stop());
            window.location.assign(path);
          } else {
            setError('Нужен QR для посещаемости с этого сайта.');
          }
        }, 250);
      } catch {
        if (!closed) {
          setError('Не удалось открыть камеру. Можно сделать снимок или выбрать фото.');
          setCameraOn(false);
        }
      }
    }

    start();
    return () => {
      closed = true;
      clearInterval(timer);
      stream?.getTracks().forEach(track => track.stop());
      preview.srcObject = null;
    };
  }, [cameraOn]);

  async function scanPhoto(event) {
    const input = event.currentTarget;
    const file = input.files[0];
    if (!file) return;
    input.value = '';
    setError('');
    setReading(true);
    const source = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = source;
      await image.decode();
      const context = document.createElement('canvas').getContext('2d');
      const text = readQr(context, image, image.naturalWidth, image.naturalHeight, 1600);
      const path = text && attendancePath(text, window.location.origin);
      if (!input.isConnected) return;
      if (path) window.location.assign(path);
      else setError(text ? 'Нужен QR для посещаемости с этого сайта.' : 'QR не виден на фото. Попробуй снять код ближе и без бликов.');
    } catch {
      if (input.isConnected) setError('Не удалось открыть фото. Попробуй выбрать другой снимок.');
    } finally {
      URL.revokeObjectURL(source);
      if (input.isConnected) setReading(false);
    }
  }

  function selectPhoto(input) {
    setCameraOn(false);
    input.current.click();
  }

  return (
    <Dialog title="Отсканировать QR" close={close}>
      <div className="form-stack qr-scanner">
        <p>{canStream
          ? 'Наведи камеру на QR преподавателя или используй снимок.'
          : 'Для прямого доступа к камере нужен защищённый адрес. Сделай снимок QR или выбери готовое фото.'}</p>
        {cameraOn && (
          <div className="scan-preview">
            <video ref={video} autoPlay muted playsInline aria-label="Изображение с камеры" />
            {!cameraReady && <p role="status">Ожидание доступа к камере…</p>}
          </div>
        )}
        <div className="scan-actions">
          {canStream && (
            <button className="button primary" disabled={reading} onClick={() => {
              setError('');
              setCameraReady(false);
              setCameraOn(!cameraOn);
            }}><Camera size={18} /> {cameraOn ? 'Выключить камеру' : 'Включить камеру'}</button>
          )}
          <button className={`button ${canStream ? 'secondary' : 'primary'}`} disabled={reading} onClick={() => selectPhoto(photo)}><Camera size={18} /> Сделать снимок</button>
          <button className="button secondary" disabled={reading} onClick={() => selectPhoto(upload)}><ImagePlus size={18} /> Выбрать фото</button>
        </div>
        <input ref={photo} type="file" accept="image/*" capture="environment" hidden onChange={scanPhoto} />
        <input ref={upload} type="file" accept="image/*" hidden onChange={scanPhoto} />
        {reading && <p role="status">Распознаём QR…</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </Dialog>
  );
}
