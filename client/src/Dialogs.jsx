import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Maximize, QrCode, RefreshCw, X } from 'lucide-react';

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
