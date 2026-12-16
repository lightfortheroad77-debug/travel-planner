import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);

// Phones keep a home-screen app open for days, so it can sit on an old version. Each time it comes back to the
// front, look for a newer one and reload into it, unless something is being typed or edited.
const running = document.querySelector('script[type="module"][src*="assets/"]')?.getAttribute('src')?.split('/').pop();
async function updateIfNewer() {
  if (!running || document.visibilityState !== 'visible') return;
  try {
    const page = await (await fetch(`./?check=${Date.now()}`, { cache: 'no-store' })).text();
    const newest = page.match(/assets\/([^"']+\.js)/)?.[1];
    if (!newest || newest === running || sessionStorage.getItem('updated-to') === newest) return;
    if (document.querySelector('.modal-backdrop,.inline-editor,form') || document.activeElement?.matches('input,textarea,select')) return;
    sessionStorage.setItem('updated-to', newest); // once per version, so a slow cache can't cause a reload loop
    window.location.reload();
  } catch { /* offline: carry on with what we have */ }
}
document.addEventListener('visibilitychange', updateIfNewer);
window.addEventListener('pageshow', updateIfNewer);
