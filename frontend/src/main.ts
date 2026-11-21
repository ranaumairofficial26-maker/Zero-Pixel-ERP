import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { environment } from './environments/environment';

const isLocalHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

if (environment.production && !isLocalHost && typeof window !== 'undefined') {
  const noop = () => {};
  console.log = noop;
  console.debug = noop;
  console.info = noop;
  console.warn = noop;

  document.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  document.addEventListener('keydown', (event) => {
    const key = event.key.toUpperCase();
    const isInspectShortcut =
      key === 'F12' ||
      (event.ctrlKey && event.shiftKey && (key === 'I' || key === 'J' || key === 'C')) ||
      (event.ctrlKey && key === 'U');

    if (isInspectShortcut) {
      event.preventDefault();
    }
  });
}

bootstrapApplication(App, appConfig)
  .catch((err) => {
    if (!environment.production || isLocalHost) {
      console.error(err);
    }
  });
