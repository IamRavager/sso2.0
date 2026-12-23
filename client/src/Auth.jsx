import React, { useState } from 'react';
import { GraduationCap, School } from 'lucide-react';
import { request } from './api.js';

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-icon" aria-hidden="true" />
      <span>SSO 2.0<small>Учебный журнал</small></span>
    </div>
  );
}

export default function Auth({ onLogin, forCheckIn }) {
  const [register, setRegister] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(path, body) {
    setError('');
    setPending(true);
    try {
      onLogin(await request(`/auth/${path}`, { method: 'POST', body }));
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    submit(register ? 'register' : 'login', Object.fromEntries(new FormData(event.currentTarget)));
  }

  return (
    <main className="auth-layout">
      <section className="auth-panel">
        <Brand />
        <div className="auth-content">
          <h1>{register ? 'Создать аккаунт' : 'Вход в SSO 2.0'}</h1>
          <p>{forCheckIn ? 'Войди как студент, чтобы отметить посещение.' : 'Расписание занятий и посещаемость в одном месте.'}</p>
          <form className="form-stack" onSubmit={handleSubmit}>
            {register && <label>Имя<input name="name" autoComplete="name" minLength="2" maxLength="80" required /></label>}
            <label>Email<input name="email" type="email" autoComplete="email" placeholder="name@example.com" required /></label>
            <label>Пароль<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} placeholder={register ? 'От 8 символов' : undefined} required /></label>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="button primary" disabled={pending}>{pending ? 'Подождите…' : register ? 'Зарегистрироваться' : 'Войти'}</button>
          </form>
          <button className="text-button auth-toggle" type="button" onClick={() => { setRegister(!register); setError(''); }}>
            {register ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт студента'}
          </button>
          {!register && (
            <div className="demo">
              <p>Демонстрационные аккаунты</p>
              <div className="demo-buttons">
                {!forCheckIn && <button className="button secondary" disabled={pending} onClick={() => submit('login', { email: 'teacher@campus.test', password: 'CampusDemo2026!' })}><School size={17} /> Преподаватель</button>}
                <button className="button secondary" disabled={pending} onClick={() => submit('login', { email: 'student@campus.test', password: 'CampusDemo2026!' })}><GraduationCap size={18} /> Студент</button>
              </div>
            </div>
          )}
        </div>
      </section>
      <aside className="auth-visual">
        <img className="auth-logo" src="/satbayev-mark.png" alt="Satbayev University" width="640" height="640" />
        <div><h2>Посещаемость по QR</h2><p>Откройте QR на занятии и проверьте отметки в журнале.</p></div>
      </aside>
    </main>
  );
}
