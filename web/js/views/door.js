import { plural } from '../format.js';
import { lessonsOf } from '../progress.js';
import { $ } from '../ui.js';

export function door(app, message = '', onEnter) {
  const total = app.course.levels.flatMap(lessonsOf).length;
  let mode = message ? 'login' : 'register';

  function draw(error = message) {
    const isNew = mode === 'register';
    app.view.innerHTML = `<div class="door">
      <div class="stack">
        <h1>Английский от первых слов до C1</h1>
        <p>Сначала короткий тест найдёт ваш уровень. Дальше ${plural(total, 'урок', 'урока', 'уроков')} по порядку: правила на русском, слова, тексты, упражнения с проверкой. Карта покажет, что пройдено и что впереди.</p>
        <div class="scale" aria-hidden="true">${app.course.levels.map((l, i) => `<i class="${l.id}" style="height:${30 + i * 17.5}%">${l.name}</i>`).join('')}</div>
      </div>
      <form>
        <h2>${isNew ? 'Создать аккаунт' : 'Войти'}</h2>
        <label>Логин<input id="login" name="username" autocomplete="username" autocapitalize="off" required minlength="3" maxlength="64"></label>
        <label>Пароль<input id="password" name="password" type="password" autocomplete="${isNew ? 'new-password' : 'current-password'}" required minlength="8" maxlength="200"></label>
        ${isNew ? '<p class="soft">Не короче 8 символов. Восстановления по почте нет, поэтому сохраните пароль.</p>' : ''}
        <p class="error-text" role="alert"></p>
        <button type="submit">${isNew ? 'Начать' : 'Войти'}</button>
        <button type="button" class="link" id="switch">${isNew ? 'У меня уже есть аккаунт' : 'Создать новый аккаунт'}</button>
      </form></div>`;
    $('.error-text').textContent = error;
    $('#switch').onclick = () => {
      mode = isNew ? 'login' : 'register';
      draw('');
    };
    $('form').onsubmit = async (event) => {
      event.preventDefault();
      const button = $('[type=submit]');
      button.disabled = true;
      try {
        await app.store.backend[mode]($('#login').value, $('#password').value);
        await app.store.load();
        onEnter();
      } catch (failure) {
        $('.error-text').textContent = failure.message;
        button.disabled = false;
      }
    };
  }
  draw();
}
