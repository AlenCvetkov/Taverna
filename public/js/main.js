import { initLanguage } from './core/language.js';
import { initializeApplication } from './application.js';
// A phone keyboard can shrink or pan the visible area without resizing the layout.
const viewport = window.visualViewport;
if (viewport) {
  const syncEditor = () => {
    const style = document.documentElement.style;
    const top = Math.max(0, viewport.offsetTop);
    const keyboardTop = navigator.virtualKeyboard?.boundingRect?.top;
    const bottom = Math.min(window.innerHeight, top + viewport.height,
      keyboardTop > top ? keyboardTop : Infinity);
    style.setProperty('--order-top', top + 'px');
    style.setProperty('--order-height', Math.max(0, bottom - top) + 'px');
  };
  viewport.addEventListener('resize', syncEditor);
  viewport.addEventListener('scroll', syncEditor);
  window.addEventListener('resize', syncEditor);
  navigator.virtualKeyboard?.addEventListener('geometrychange', syncEditor);
  document.addEventListener('fullscreenchange', syncEditor);
  syncEditor();
}

initLanguage();
initializeApplication();
