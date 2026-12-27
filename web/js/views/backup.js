import { dayKey } from '../progress.js';
import { $ } from '../ui.js';

export function backup(app) {
  const { backend } = app.store;
  if (!backend.backup) return app.go('map');
  app.view.className = 'narrow';
  app.view.innerHTML = `<div class="stack"><h1>Копия прогресса</h1>
    <p>Прогресс хранится в этом браузере. Он пропадёт, если очистить данные браузера, и не виден в другом браузере или на другом устройстве. Поэтому раз в неделю сохраняйте копию.</p>
    <div><button id="save">Сохранить копию в файл</button></div>
    <h2>Загрузить копию</h2>
    <p>Прогресс из файла заменит тот, что сейчас в браузере.</p>
    <label>Файл с копией<input type="file" id="file" accept=".json,application/json"></label>
    <div><button class="plain" id="restore" disabled>Заменить прогресс</button></div>
    <p class="error-text" role="alert"></p></div>`;
  $('#save').onclick = async () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([await backend.exportText()], { type: 'application/json' }));
    link.download = `english-scale-${dayKey()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  };
  const file = $('#file');
  file.onchange = () => { $('#restore').disabled = !file.files.length; };
  $('#restore').onclick = async () => {
    try {
      await backend.importText(await file.files[0].text());
      await app.store.load();
      app.go('map');
    } catch (error) {
      $('.error-text').textContent = error.message;
    }
  };
}
