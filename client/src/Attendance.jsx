import React, { useEffect, useState } from 'react';
import { Check, Maximize, QrCode, RefreshCw } from 'lucide-react';
import QRCode from 'qrcode';
import { request } from './api.js';
import { today } from './dates.js';
import { Dialog } from './Dialogs.jsx';

const sources = { qr: 'По QR', manual: 'Вручную' };

function QrImage({ link, className }) {
  const [image, setImage] = useState('');
  useEffect(() => { QRCode.toDataURL(link, { width: 768, margin: 4 }).then(setImage); }, [link]);
  return image && <img className={className} src={image} alt="QR-код для отметки на занятии" />;
}

function QrPanel({ api, lesson, changed }) {
  const [qr, setQr] = useState(lesson);
  const [now, setNow] = useState(Date.now);
  const [large, setLarge] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  // Раз в секунду обновляем время, а при закрытии окна останавливаем таймер.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const seconds = Math.ceil((new Date(qr.qr_expires_at).getTime() - now) / 1000);
  const active = qr.qr_code && seconds > 0;
  const isToday = lesson.date === today();
  const link = `${window.location.origin}/check-in/${qr.qr_code}`;

  async function toggle() {
    setError('');
    setPending(true);
    try {
      const result = await api(`/lessons/${lesson.id}/qr`, { method: active ? 'DELETE' : 'POST' });
      setQr(result ?? {});
      setNow(Date.now());
      changed();
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="qr-panel">
      {error && <p className="error" role="alert">{error}</p>}
      {active ? (
        <>
          <QrImage link={link} />
          <p className="qr-timer">Код действует {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</p>
          <button className="button secondary" onClick={() => setLarge(true)}><Maximize size={16} /> Крупный QR</button>
          <input className="qr-link" value={link} aria-label="Ссылка для отметки" readOnly onFocus={event => event.target.select()} />
        </>
      ) : (
        <div className="qr-placeholder">
          <QrCode size={30} />
          <p>{isToday ? 'Откройте код, чтобы студенты могли отметить посещение.' : 'QR можно открыть только в день занятия. Отметки в списке ниже можно поставить вручную.'}</p>
        </div>
      )}
      <button className={`button ${active ? 'secondary' : 'primary'}`} disabled={pending || (!active && !isToday)} onClick={toggle}>
        {active ? 'Закрыть отметку' : 'Открыть QR на 5 минут'}
      </button>
      {large && active && (
        <Dialog title={lesson.title} subtitle={lesson.topic} close={() => setLarge(false)} wide>
          <QrImage link={link} className="project-qr" />
          <p className="project-caption">Открой камеру телефона и наведи её на код.</p>
        </Dialog>
      )}
    </section>
  );
}

function Roster({ api, lesson, changed }) {
  const path = `/lessons/${lesson.id}/attendance`;
  const [students, setStudents] = useState(null);
  const [error, setError] = useState('');

  async function load() {
    setError('');
    try {
      setStudents(await api(path));
    } catch (error) {
      setError(error.message);
    }
  }
  useEffect(() => { load(); }, []);

  async function mark(student, present) {
    try {
      await api(`${path}/${student.id}`, { method: 'PUT', body: { present } });
      await load();
      changed();
    } catch (error) {
      setError(error.message);
    }
  }

  return (
    <section className="roster">
      <div className="roster-heading">
        <div>
          <h3>Список студентов</h3>
          {students && <p>Отмечены {students.filter(student => student.source).length} из {students.length}</p>}
        </div>
        <button className="icon-button" aria-label="Обновить журнал" onClick={() => { load(); changed(); }}><RefreshCw size={18} /></button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!students && !error && <p>Загрузка журнала…</p>}
      {students?.length === 0 && <p>На курс пока никто не записан.</p>}
      {students?.map(student => (
        <label key={student.id} className="person-row">
          <span>{student.name}<small>{sources[student.source] ?? 'Без отметки'}</small></span>
          <input type="checkbox" checked={!!student.source} aria-label={`Посещение: ${student.name}`}
            onChange={event => mark(student, event.target.checked)} />
        </label>
      ))}
    </section>
  );
}

export function AttendanceDialog({ api, lesson, showQr, close, changed }) {
  return (
    <Dialog title={showQr ? 'Отметка по QR' : 'Журнал посещаемости'} subtitle={lesson.topic} close={close} wide>
      {showQr && <QrPanel api={api} lesson={lesson} changed={changed} />}
      <Roster api={api} lesson={lesson} changed={changed} />
    </Dialog>
  );
}

export function CheckIn({ account, code, logout }) {
  const [message, setMessage] = useState('');
  const [topic, setTopic] = useState('');
  const [pending, setPending] = useState(false);

  async function mark() {
    setPending(true);
    setMessage('');
    try {
      const result = await request(`/check-ins/${encodeURIComponent(code)}`, { token: account.token, method: 'POST' });
      setTopic(result.topic);
    } catch (error) {
      if (error.status === 401) logout();
      else setMessage(error.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="checkin-layout">
      <section className="checkin-card">
        <span className="stat-icon">{topic ? <Check size={26} /> : <QrCode size={26} />}</span>
        <h1>{topic ? 'Посещение отмечено' : 'Отметиться на занятии'}</h1>
        <p>{topic || account.user.name}</p>
        {message && <p role="alert" className="error">{message}</p>}
        {account.user.role === 'teacher' ? (
          <button className="button primary" onClick={logout}>Войти как студент</button>
        ) : (
          !topic && <button className="button primary" disabled={pending} onClick={mark}>{pending ? 'Подтверждение…' : 'Подтвердить посещение'}</button>
        )}
        <a className="text-button" href="/">В личный кабинет</a>
      </section>
    </main>
  );
}
