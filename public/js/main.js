import { initLanguage } from './core/language.js';
import { initializeApplication } from './application.js';
// A phone keyboard can shrink or pan the visible area without resizing the layout.
const viewport = window.visualViewport;
if (viewport) {
  const syncEditor = () => {
    const style = document.documentElement.style;
    style.setProperty('--order-top', viewport.offsetTop + 'px');
    style.setProperty('--order-height', viewport.height + 'px');
  };
  viewport.addEventListener('resize', syncEditor);
  viewport.addEventListener('scroll', syncEditor);
  syncEditor();
}

initLanguage();
initializeApplication();
