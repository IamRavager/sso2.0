import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BookOpen, CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardList,
  Clock3, GraduationCap, LogOut, MapPin, Pencil, Plus, QrCode, Users,
} from 'lucide-react';
import Auth, { Brand } from './Auth.jsx';
import { AttendanceDialog, CheckIn } from './Attendance.jsx';
import { JoinForm, LessonForm } from './Dialogs.jsx';
import QrScanner from './QrScanner.jsx';
import { request } from './api.js';
import { ended, formatDate, shiftDate, today, weekOf } from './dates.js';
import './style.css';

const storageKey = 'campus-account';

function WeekPicker({ date, select }) {
  const week = weekOf(date);
  const days = Array.from({ length: 7 }, (_, index) => shiftDate(week, index));
  const month = formatDate(date, { month: 'long', year: 'numeric' }).replace(/ г\.$/, '');

  return (
    <div className="calendar-panel">
      <div className="calendar-heading">
        <strong className="month-title">{month}</strong>
        <div>
          <button className="text-button today-button" onClick={() => select(today())}>Сегодня</button>
          <button className="icon-button" aria-label="Предыдущая неделя" onClick={() => select(shiftDate(date, -7))}><ChevronLeft size={19} /></button>
          <button className="icon-button" aria-label="Следующая неделя" onClick={() => select(shiftDate(date, 7))}><ChevronRight size={19} /></button>
        </div>
      </div>
      <div className="week">
        {days.map(day => (
          <button key={day} aria-label={formatDate(day, { weekday: 'long', month: 'long', day: 'numeric' })}
            aria-pressed={date === day} className={`day ${date === day ? 'day-selected' : ''}`} onClick={() => select(day)}>
            <span>{formatDate(day, { weekday: 'short' })}</span>
            <strong>{day.slice(-2).replace(/^0/, '')}</strong>
            <i className={day === today() ? 'today-dot' : ''} />
          </button>
        ))}
      </div>
    </div>
  );
}

function LessonCard({ lesson, teacher, journal, open }) {
  const qrOpen = lesson.qr_code && new Date(lesson.qr_expires_at).getTime() > Date.now();
  return (
    <article className="lesson">
      <div className="lesson-time"><strong>{lesson.start}</strong><span>{lesson.end}</span></div>
      <div className="lesson-info">
        <div className="lesson-kicker">{lesson.title}{journal && <span> · {formatDate(lesson.date, { day: 'numeric', month: 'short' })}</span>}</div>
        <h3>{lesson.topic}</h3>
        <div className="lesson-meta"><span><MapPin size={14} /> {lesson.room}</span><span><Users size={14} /> {lesson.group_name}</span></div>
      </div>
      <div className="lesson-actions">
        {teacher ? (
          <>
            {journal ? (
              <button className="button secondary lesson-button" onClick={() => open('journal', lesson)}><ClipboardList size={16} /> Журнал</button>
            ) : (
              <>
                <button className="icon-button edit-button" aria-label={`Редактировать: ${lesson.topic}`} onClick={() => open('edit', lesson)}><Pencil size={16} /></button>
                <button className={`button secondary lesson-button${qrOpen ? ' qr-open' : ''}`} onClick={() => open('qr', lesson)}><QrCode size={17} /> {qrOpen ? 'Открытый QR' : 'Показать QR'}</button>
              </>
            )}
          </>
        ) : (
          <span className={`lesson-status ${lesson.present ? 'present-status' : ''}`}>
            {lesson.present ? <><Check size={15} /> Присутствовал</> : ended(lesson) ? 'Нет отметки' : 'Предстоит'}
          </span>
        )}
      </div>
    </article>
  );
}

function Stats({ lessons, teacher, date }) {
  const day = lessons.filter(lesson => lesson.date === date);
  const past = lessons.filter(ended);
  const stats = [
    { Icon: CalendarDays, count: day.length, label: 'Занятий на выбранный день' },
    { Icon: BookOpen, count: new Set(lessons.map(lesson => lesson.course_id)).size, label: 'Дисциплин в расписании' },
    teacher
      ? { Icon: Users, count: day.reduce((sum, lesson) => sum + lesson.marked, 0), label: 'Отметок за выбранный день' }
      : { Icon: Check, count: past.filter(lesson => lesson.present).length, label: 'Посещённых занятий' },
  ];
  return (
    <section className="stats" aria-label="Сводка">
      {stats.map(({ Icon, count, label }) => (
        <div className="stat" key={label}>
          <span className="stat-icon"><Icon size={21} /></span>
          <div><strong>{count}</strong><span>{label}</span></div>
        </div>
      ))}
    </section>
  );
}

function Dashboard({ account, logout }) {
  const { user, token } = account;
  const teacher = user.role === 'teacher';
  const [page, setPage] = useState('schedule');
  const [date, setDate] = useState(today);
  const [lessons, setLessons] = useState(null);
  const [courses, setCourses] = useState([]);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState(null);
  const api = useCallback(async (path, options) => {
    try {
      return await request(path, { ...options, token });
    } catch (error) {
      if (error.status === 401) logout();
      throw error;
    }
  }, [token, logout]);

  const load = useCallback(async () => {
    setError('');
    try {
      const [schedule, disciplines] = await Promise.all([api('/lessons'), api('/courses')]);
      setLessons(schedule);
      setCourses(disciplines);
    } catch (error) {
      setError(error.message);
    }
  }, [api]);
  useEffect(() => { load(); }, [load]);

  const journal = page === 'journal';
  const pageTitle = journal ? 'Посещаемость' : 'Расписание';
  const shown = journal
    ? [...(lessons ?? [])].reverse().filter(lesson => teacher || lesson.present || ended(lesson))
    : (lessons ?? []).filter(lesson => lesson.date === date);
  const open = (type, lesson) => setDialog({ type, lesson });
  const close = () => setDialog(null);
  const initials = user.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('');

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <nav className="nav" aria-label="Разделы кабинета">
          <button aria-current={!journal ? 'page' : undefined} onClick={() => setPage('schedule')}><CalendarDays size={20} /> Расписание</button>
          <button aria-current={journal ? 'page' : undefined} onClick={() => setPage('journal')}><ClipboardList size={20} /> Посещаемость</button>
        </nav>
        <div className="sidebar-bottom">
          <div className="profile"><span className="avatar">{initials}</span><span><strong>{user.name}</strong><small>{teacher ? 'Преподаватель' : 'Студент'}</small></span></div>
          <button className="logout" onClick={logout}><LogOut size={18} /> Выйти</button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div><span className="top-role">{teacher ? 'Кабинет преподавателя' : 'Кабинет студента'}</span><ChevronRight size={14} /><span>{pageTitle}</span></div>
          <div className="top-date"><CalendarDays size={15} /> {formatDate(today(), { day: 'numeric', month: 'long', year: 'numeric' })}</div>
          <button className="icon-button mobile-logout" aria-label="Выйти" onClick={logout}><LogOut size={19} /></button>
        </header>
        <main className="content">
          <div className="page-heading">
            <div><h1>{pageTitle}</h1><p>{journal ? 'Отметки о посещении занятий' : teacher ? 'Занятия, группы и отметка по QR' : 'Занятия и аудитории твоих курсов'}</p></div>
            <div className="page-actions">
              {!teacher && <button className="button primary" onClick={() => open('scan')}><QrCode size={19} /> Отсканировать QR</button>}
              <button className={`button ${teacher ? 'primary' : 'secondary'}`} disabled={teacher && !courses.length} onClick={() => open(teacher ? 'edit' : 'join')}>
                <Plus size={19} /> {teacher ? 'Новое занятие' : 'Присоединиться к курсу'}
              </button>
            </div>
          </div>
          {error && <div className="error load-error" role="alert"><span>{error}</span><button className="text-button" onClick={load}>Повторить</button></div>}
          {!journal && (
            <>
              <section className="hero">
                <div className="hero-copy">
                  <div className="hero-label">{formatDate(today(), { weekday: 'long', day: 'numeric', month: 'long' })}</div>
                  <h2>{user.name.split(/\s+/)[0]}, добро пожаловать!</h2>
                  <p>{teacher ? 'Выберите занятие, чтобы открыть QR или проверить журнал.' : 'Проверь расписание и отметки о посещении.'}</p>
                </div>
                <div className="hero-art" aria-hidden="true">{teacher ? <QrCode size={52} /> : <GraduationCap size={55} />}</div>
              </section>
              {lessons !== null && <Stats lessons={lessons} teacher={teacher} date={date} />}
            </>
          )}
          <div className="dashboard-grid">
            <section className="schedule" aria-label={pageTitle}>
              <div className="section-heading"><h2>{journal ? 'Журнал занятий' : 'Занятия'}</h2>{lessons !== null && <span>{shown.length}</span>}</div>
              {!journal && <WeekPicker date={date} select={setDate} />}
              {!journal && <h3 className="date-heading">{formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>}
              {lessons === null && !error && <div className="empty" role="status">Загрузка расписания…</div>}
              {lessons !== null && !shown.length && <div className="empty"><CalendarDays size={24} /><strong>{journal ? 'Пока нет занятий в журнале' : 'На этот день занятий нет'}</strong></div>}
              {shown.length > 0 && (
                <div className="lesson-list">
                  {shown.map(lesson => <LessonCard key={lesson.id} lesson={lesson} teacher={teacher} journal={journal} open={open} />)}
                </div>
              )}
            </section>
            <aside className="dashboard-side">
              <div className="section-heading"><h2>Мои дисциплины</h2></div>
              <div className="courses-panel">
                {lessons !== null && !courses.length && <p>{teacher ? 'Здесь появятся Ваши дисциплины.' : 'Здесь появятся дисциплины, когда ты присоединишься к курсу.'}</p>}
                {courses.map(course => (
                  <div className="course" key={course.id}>
                    <span className="course-icon"><BookOpen size={17} /></span>
                    <div><strong>{course.title}</strong><small>{course.group_name}</small></div>
                    {teacher && <span className="course-code" title="Код курса">{course.join_code}</span>}
                  </div>
                ))}
              </div>
              {!journal && (
                <div className="hint">
                  <span className="stat-icon">{teacher ? <QrCode size={20} /> : <Clock3 size={20} />}</span>
                  <h3>{teacher ? 'Отметка без PDF' : 'Отметка на занятии'}</h3>
                  <p>{teacher ? 'Откройте QR нужного занятия и покажите его группе прямо в браузере.' : 'Когда преподаватель покажет QR, нажми «Отсканировать QR».'}</p>
                </div>
              )}
            </aside>
          </div>
        </main>
      </div>
      {dialog?.type === 'edit' && <LessonForm api={api} lesson={dialog.lesson} date={date} courses={courses} close={close} onSaved={newDate => { setDate(newDate); setPage('schedule'); close(); load(); }} />}
      {dialog?.type === 'join' && <JoinForm api={api} close={close} onSaved={() => { close(); load(); }} />}
      {dialog?.type === 'scan' && <QrScanner close={close} />}
      {(dialog?.type === 'qr' || dialog?.type === 'journal') && <AttendanceDialog api={api} lesson={dialog.lesson} showQr={dialog.type === 'qr'} close={close} changed={load} />}
    </div>
  );
}

function App() {
  const [account, setAccount] = useState(() => {
    try { return JSON.parse(localStorage.getItem(storageKey)); }
    catch { return null; }
  });
  const code = window.location.pathname.match(/^\/check-in\/([^/]+)\/?$/)?.[1];
  function login(newAccount) {
    localStorage.setItem(storageKey, JSON.stringify(newAccount));
    setAccount(newAccount);
  }
  function logout() {
    localStorage.removeItem(storageKey);
    setAccount(null);
  }

  if (!account) return <Auth onLogin={login} forCheckIn={!!code} />;
  if (code) return <CheckIn account={account} code={code} logout={logout} />;
  return <Dashboard account={account} logout={logout} />;
}

createRoot(document.getElementById('root')).render(<App />);
