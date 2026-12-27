const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FRESH_MS = 7000, KEEP = 120;
const floorOf = p => /(?:on|of) the ([^ ]+(?: [^ ]+)?) floor of $/.exec(p)?.[1] || (/roof of $/.test(p) ? 'roof' : null);
const tidy = s => String(s || '').replace(/\s*\((~est|last seen)\)/, '').replace(/ — (est\.|last seen) /, ', ');

export class TacticalLog {
    constructor(rootEl = null) {
        this.root = rootEl;
        this.entries = [];
        this.nextId = 1;
        this.marked = new Set();
        rootEl?.addEventListener?.('mouseenter', () => { const list = rootEl.querySelector('.feed-list'); if (list) list.scrollTop = list.scrollHeight; });
        this.render();
    }

    reset() {
        this.entries = [];
        this.nextId = 1;
        this.marked = new Set();
        this.rest();
        this.render();
    }

    getEntry(id) {
        return this.entries.find(e => e.id === id) || null;
    }

    push({ text = '', cls = '', kind = 'system', round = 1, location = null, prefix = null, tag = null, suffix = '', dedupeKey = null } = {}) {
        const msg = String(text || '').trim();
        if (!msg) return null;
        if (dedupeKey && this.entries.slice(-5).some(e => e.round === round && e.dedupeKey === dedupeKey)) return null;
        const entry = {
            id: this.nextId++,
            round,
            kind,
            cls,
            text: msg,
            prefix,
            tag: tag || location?.tag || null,
            suffix: suffix || '',
            location: location ? { ...location } : null,
            estimated: !!location?.estimated,
            lastSeen: !!location?.lastSeen,
            dedupeKey,
            times: 1
        };
        const same = this.entries.findIndex((e, i) => i >= this.entries.length - 6 && e.round === round && e.text === msg);
        if (same >= 0) entry.times += this.entries.splice(same, 1)[0].times;
        this.entries.push(entry);
        if (this.entries.length > KEEP) this.entries.shift();
        this.wake();
        this.render({ latest: entry.id });
        return entry;
    }

    wake() {
        this.root?.classList?.toggle?.('fresh', true);
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.rest(), FRESH_MS); this.timer?.unref?.();
    }

    rest() {
        clearTimeout(this.timer);
        this.root?.classList?.toggle?.('fresh', false);
    }

    setMarked(ids) {
        const next = new Set(ids);
        if (next.size === this.marked.size && [...next].every(id => this.marked.has(id))) return;
        this.marked = next;
        this.render();
    }

    toText() {
        return this.entries.map(e => `[R${e.round} · ${String(e.kind).toUpperCase()}] ${e.text}${e.location && e.estimated ? ' [~est]' : ''}`).join('\n');
    }

    renderEntryHtml(e, latest = false) {
        const place = t => `<b class="feed-place">${esc(t)}</b>`;
        let body = esc(tidy(e.text));
        if (e.prefix != null && e.tag) {
            const p = tidy(e.prefix), floor = floorOf(p), lead = p.replace(/,? (?:on the (?:.+ floor|roof) of|in|outside|on|at) $/, ' · ');
            body = `${esc(lead)}${place(e.tag)}${floor ? `<span class="feed-floor"> ${esc(floor === 'roof' ? 'roof' : `floor ${parseInt(floor, 10) || floor}`)}</span>` : ''}${/scattering/.test(e.suffix) ? '' : esc(tidy(e.suffix))}`;
        }
        else if (e.location?.tag && e.text.includes(e.location.tag)) { const i = e.text.indexOf(e.location.tag); body = `${esc(tidy(e.text.slice(0, i)))}${place(e.location.tag)}${esc(tidy(e.text.slice(i + e.location.tag.length)))}`; }
        if (e.times > 1) body += ` <small>×${e.times}</small>`;
        const kind = `${esc(e.kind)} ${esc(e.cls)}${latest ? ' latest' : ''}`;
        if (!e.location) return `<div class="feed-line ${kind}"><span class="feed-text">${body}</span><i class="feed-gap"></i></div>`;
        const on = this.marked.has(e.id);
        return `<div class="feed-line clickable ${kind}"><button type="button" class="feed-text" data-act="focusLog" data-arg="${e.id}" title="Go there">${body}</button><button type="button" class="feed-spot${e.estimated ? ' rough' : ''}${on ? ' on' : ''}" data-act="toggleMark" data-arg="${e.id}" aria-label="${on ? 'Take the mark off the map' : 'Mark on the map'}" title="${on ? 'Take the mark off the map' : 'Mark on the map'}"></button></div>`;
    }

    render({ latest = null } = {}) {
        if (!this.root) return;
        const was = this.root.querySelector?.('.feed-list'), stay = was && was.scrollHeight - was.scrollTop - was.clientHeight > 24 ? was.scrollTop : null;
        let round = null;
        const lines = this.entries.map(e => { const head = e.round !== round ? `<div class="feed-round">Round ${e.round}</div>` : ''; round = e.round; return head + this.renderEntryHtml(e, e.id === latest); });
        this.root.innerHTML = `<div class="feed-list">${lines.join('')}</div>`;
        const list = this.root.querySelector?.('.feed-list');
        if (list) list.scrollTop = stay == null || latest != null ? list.scrollHeight : stay;
    }
}
