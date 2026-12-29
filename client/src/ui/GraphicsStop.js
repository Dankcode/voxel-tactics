const KEY = 'fireteam.graphicsLost', DAY = 864e5;
const BUILD = typeof __BUILD__ !== 'undefined' ? `${__BUILD__.commit} ${__BUILD__.time}` : 'dev';

const TEXT = {
    lost: ['The graphics card stopped', 'The browser reset the graphics card, so the picture is gone. Start the map again. The walls in front of the camera then stay up, which asks less of the card.', 'Start again'],
    blocked: ['3D is switched off in this browser', 'After several graphics faults a browser switches 3D off until it is restarted. Quit the browser completely, open it again, then start the map.', 'Try again']
};

export function plainView(now = Date.now(), store = globalThis.localStorage) {
    try { const q = JSON.parse(store.getItem(KEY)); return !!q && q.build === BUILD && now - q.at < DAY; } catch { return false; }
}

export function showGraphicsStop(kind) {
    let el = document.getElementById('graphics-stop'); if (!el) { el = document.createElement('div'); el.id = 'graphics-stop'; document.body.append(el); }
    const [title, text, action] = TEXT[kind]; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', title);
    el.innerHTML = `<div><h2>${title}</h2><p>${text}</p><button type="button">${action}</button></div>`;
    el.querySelector('button').onclick = () => location.reload(); el.querySelector('button').focus();
}

export function rememberLoss(now = Date.now(), store = globalThis.localStorage) { try { store.setItem(KEY, JSON.stringify({ build: BUILD, at: now })); } catch { return; } }

export function watchGraphics(canvas) { canvas.addEventListener('webglcontextlost', () => { rememberLoss(); showGraphicsStop('lost'); }); }

export const isGraphicsFault = err => /webgl context/i.test(err?.message || '');
