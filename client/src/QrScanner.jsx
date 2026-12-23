import React, { useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import jsQR from 'jsqr';
import { Dialog } from './Dialogs.jsx';

// Рисует фото на canvas, чтобы получить его пиксели, и ищет на них QR-код.
async function readQr(file) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  // Крупный код лучше читается на маленькой картинке, а мелкий — на большой.
  for (const width of [600, 1200]) {
    canvas.width = width;
    canvas.height = Math.round(width * image.height / image.width);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(pixels.data, pixels.width, pixels.height);
    if (code) return code.data;
  }
  return '';
}

export default function QrScanner({ close }) {
  const input = useRef(null);
  const [error, setError] = useState('');

  async function scan(event) {
    const [file] = event.target.files;
    if (!file) return;
    setError('');
    try {
      const link = await readQr(file);
      // Берём из ссылки только код занятия и всегда остаёмся на своём сайте.
      const code = link.match(/\/check-in\/([\w-]+)$/)?.[1];
      if (code) window.location.assign(`/check-in/${code}`);
      else setError('QR занятия не найден. Сними код целиком и без бликов.');
    } catch {
      setError('Не удалось открыть фото. Попробуй другой снимок.');
    }
  }

  return (
    <Dialog title="Отсканировать QR" close={close}>
      <div className="form-stack">
        <p>Сфотографируй QR преподавателя или выбери готовое фото.</p>
        <button className="button primary" onClick={() => input.current.click()}><Camera size={18} /> Открыть камеру или фото</button>
        <input ref={input} type="file" accept="image/*" hidden onChange={scan} />
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </Dialog>
  );
}
