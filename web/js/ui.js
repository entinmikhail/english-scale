// Мелкие общие детали интерфейса.
import { say } from './speech.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const icon = (path) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
export const icons = {
  tick: icon('<path d="M4 13l5 5L20 6" stroke-width="4"/>'),
  sound: icon('<path d="M4 9v6h4l5 4V5L8 9zM17 8.5a5 5 0 010 7"/>'),
};

// Любой элемент с data-say произносит свой текст по нажатию или с клавиатуры.
export function enableSpeech(root) {
  const speak = (event) => {
    const target = event.target.closest('[data-say]');
    if (!target) return;
    if (event.type === 'keydown') {
      if (target.tagName === 'BUTTON' || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      event.stopPropagation();
    }
    say(target.dataset.say, target.dataset.rate ? Number(target.dataset.rate) : undefined);
  };
  root.addEventListener('click', speak);
  root.addEventListener('keydown', speak);
}
