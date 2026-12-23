import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Maximize, QrCode, RefreshCw, X } from 'lucide-react';
import QRCode from 'qrcode';
import { request } from './api.js';
import { formatDate, today } from './dates.js';
import { attendanceUrl } from './qrAddress.js';

export function Dialog({ title, subtitle, wide, close, children }) {
  const dialog = useRef(null);
  const headingId = React.useId();
  useEffect(() => { dialog.current.showModal(); }, []);

  return (
    <dialog ref={dialog} className={wide ? 'wide-dialog' : ''} aria-labelledby={headingId}
      onClose={event => { if (event.target === dialog.current) close(); }}>
      <header className="dialog-header">
        <div><h2 id={headingId}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
        <button className="icon-button" aria-label="Закрыть" onClick={() => dialog.current.close()}><X size={20} /></button>
      </header>
      {children}
    </dialog>
  );
}

export function LessonForm({ api, lesson, courses, date, close, onSaved }) {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState(false);

  async function save(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setPending(true);
    try {
      await api(lesson ? `/lessons/${lesson.id}` : '/lessons', {
        method: lesson ? 'PATCH' : 'POST', body: fields,
      });
      onSaved(fields.date);
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    setPending(true);
    setError('');
    try {
      await api(`/lessons/${lesson.id}`, { method: 'DELETE' });
      onSaved(lesson.date);
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog title={lesson ? 'Редактировать занятие' : 'Новое занятие'} close={close}>
      {confirm ? (
        <div className="form-stack">
          <p>Занятие и все отметки о посещении будут удалены.</p>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="dialog-actions">
            <button className="button secondary" onClick={() => setConfirm(false)} disabled={pending}>Отмена</button>
            <button className="button danger" onClick={remove} disabled={pending}>Удалить занятие</button>
          </div>
        </div>
      ) : (
        <form className="form-stack" onSubmit={save}>
          <label>Дисциплина
            <select name="courseId" defaultValue={lesson?.course_id ?? courses[0]?.id} disabled={!!lesson} required>
              {courses.map(course => <option key={course.id} value={course.id}>{course.title} · {course.group_name}</option>)}
            </select>
            {lesson && <input type="hidden" name="courseId" value={lesson.course_id} />}
          </label>
          <label>Тема<input name="topic" defaultValue={lesson?.topic} required maxLength="120" /></label>
          <div className="form-row">
            <label>Дата<input type="date" name="date" defaultValue={lesson?.date ?? date} required /></label>
            <label>Аудитория<input name="room" defaultValue={lesson?.room} required maxLength="40" /></label>
          </div>
          <div className="form-row">
            <label>Начало<input type="time" name="start" defaultValue={lesson?.start ?? '10:00'} required /></label>
            <label>Окончание<input type="time" name="end" defaultValue={lesson?.end ?? '11:20'} required /></label>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="dialog-actions">
            {lesson && <button type="button" className="text-button danger-text" disabled={pending} onClick={() => setConfirm(true)}>Удалить</button>}
            <button type="submit" className="button primary" disabled={pending || !courses.length}>{pending ? 'Сохранение…' : 'Сохранить'}</button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

export function JoinForm({ api, close, onSaved }) {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const { code } = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true);
    setError('');
    try {
      await api('/courses/join', { method: 'POST', body: { code } });
      onSaved();
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog title="Присоединиться к курсу" subtitle="Введи код, который дал преподаватель." close={close}>
      <form className="form-stack" onSubmit={submit}>
        <label>Код курса<input name="code" required maxLength="30" placeholder="Например, WEB2301" /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions"><button className="button primary" disabled={pending}>Присоединиться</button></div>
      </form>
    </Dialog>
  );
}

export function AttendanceDialog({ api, lesson, showQr, close, changed }) {
  const path = `/lessons/${lesson.id}`;
  const [roster, setRoster] = useState(null);
  const [qr, setQr] = useState({ qr_code: lesson.qr_code, qr_expires_at: lesson.qr_expires_at });
  const [image, setImage] = useState('');
  const [now, setNow] = useState(Date.now);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [project, setProject] = useState(false);

  const seconds = Math.max(0, Math.ceil((new Date(qr.qr_expires_at).getTime() - now) / 1000));
  const active = Boolean(qr.qr_code && seconds > 0);
  const link = active ? attendanceUrl(qr.qr_code) : '';
  const isToday = lesson.date === today();
  const count = roster?.filter(person => person.marked_at).length ?? lesson.marked;

  useEffect(() => {
    let mounted = true;
    api(`${path}/attendance`).then(rows => { if (mounted) setRoster(rows); })
      .catch(error => { if (mounted) setError(error.message); });
    return () => { mounted = false; };
  }, [api, path]);

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);

  useEffect(() => {
    let mounted = true;
    setImage('');
    setCopied(false);
    if (link) {
      QRCode.toDataURL(link, { width: 768, margin: 4 })
        .then(value => { if (mounted) setImage(value); })
        .catch(() => { if (mounted) setError('Не удалось показать QR. Можно открыть ссылку ниже.'); });
    }
    return () => { mounted = false; };
  }, [link]);

  async function run(action) {
    setError('');
    setPending(true);
    try {
      await action();
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(false);
    }
  }

  async function toggleQr() {
    if (active) {
      await api(`${path}/qr`, { method: 'DELETE' });
      setQr({});
      setProject(false);
    } else {
      const result = await api(`${path}/qr`, { method: 'POST' });
      setNow(Date.now());
      setQr(result);
    }
    changed();
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError('Скопируйте адрес из поля под QR.');
    }
  }

  return (
    <Dialog title={showQr ? 'Отметка по QR' : 'Журнал посещаемости'} subtitle={lesson.topic} close={close} wide>
      {error && <p className="error" role="alert">{error}</p>}
      {showQr && (
        <section className="qr-panel">
          {active ? (
            <>
              {image ? <img src={image} alt="QR-код для отметки на занятии" /> : <p>Подготовка QR…</p>}
              <p className="qr-timer">Код действует {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</p>
              <div className="qr-actions">
                <button className="button secondary" onClick={() => setProject(true)} disabled={!image}><Maximize size={16} /> Крупный QR</button>
                {navigator.clipboard && <button className="button secondary" onClick={copyLink}>{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? 'Скопировано' : 'Копировать'}</button>}
              </div>
              <input className="qr-link" value={link} aria-label="Ссылка для отметки" readOnly onFocus={event => event.target.select()} />
            </>
          ) : <div className="qr-placeholder"><QrCode size={30} /><p>{isToday ? 'Откройте код, чтобы студенты могли отметить посещение.' : 'QR можно открыть только в день занятия. Отметки в списке ниже можно поставить вручную.'}</p></div>}
          <button className={`button ${active ? 'secondary' : 'primary'}`} disabled={pending || (!active && !isToday)} onClick={() => run(toggleQr)}>{active ? 'Закрыть отметку' : 'Открыть QR на 5 минут'}</button>
        </section>
      )}
      <section className="roster">
        <div className="roster-heading">
          <div><h3>Список студентов</h3><p>Отмечены {count} из {roster?.length ?? lesson.total}</p></div>
          <button className="icon-button" aria-label="Обновить журнал" disabled={pending} onClick={() => run(async () => {
            setRoster(await api(`${path}/attendance`));
            changed();
          })}><RefreshCw size={18} /></button>
        </div>
        {roster === null && !error && <p>Загрузка журнала…</p>}
        {roster?.length === 0 && <p>На курс пока никто не записан.</p>}
        {roster?.map(person => (
          <label key={person.id} className="person-row">
            <span>{person.name}<small>{person.source === 'qr' ? 'По QR' : person.source === 'manual' ? 'Вручную' : 'Без отметки'}</small></span>
            <input type="checkbox" checked={!!person.marked_at} disabled={pending} onChange={event => {
              const present = event.target.checked;
              run(async () => {
                await api(`${path}/attendance/${person.id}`, { method: 'PUT', body: { present } });
                setRoster(await api(`${path}/attendance`));
                changed();
              });
            }} aria-label={`Посещение: ${person.name}`} />
          </label>
        ))}
      </section>
      {project && active && (
        <Dialog title={lesson.title} subtitle={formatDate(lesson.date, { day: 'numeric', month: 'long' })} close={() => setProject(false)} wide>
          <img className="project-qr" src={image} alt="QR-код для отметки на занятии" />
          <p className="project-caption">Открой камеру телефона и наведи её на код.</p>
        </Dialog>
      )}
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
