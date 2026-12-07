const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CORNERS = ['br', 'bl', 'tr'];
const CORNER_GLYPH = { br: '↘', bl: '↙', tr: '↗' };
const CORNER_TITLE = { br: 'Bottom-right', bl: 'Bottom-left', tr: 'Top-right' };
const INTEL_KINDS = new Set(['intel', 'contact', 'noise', 'alert', 'mark']);
const STORAGE_KEY = 'fireteam.logCorner';

function readStoredCorner() {
    try {
        const v = globalThis.localStorage?.getItem?.(STORAGE_KEY);
        return CORNERS.includes(v) ? v : 'br';
    } catch { return 'br'; }
}

function storeCorner(c) {
    try { globalThis.localStorage?.setItem?.(STORAGE_KEY, c); } catch {}
}

export class TacticalLog {
    constructor(rootEl = null) {
        this.root = rootEl;
        this.entries = [];
        this.buildings = [];
        this.nextId = 1;
        this.corner = readStoredCorner();
        this.collapsed = false;
        this.filter = 'all';
        this.showBuildings = false;
        this.view = 'log';
        this.missionInfo = { title: '', briefing: '', objective: '' };
        this.applyCornerClass();
        this.render();
    }

    reset(buildings = []) {
        this.entries = [];
        this.nextId = 1;
        this.buildings = Array.isArray(buildings) ? buildings : [];
        this.view = 'log';
        this.render();
    }

    setMission(info = {}) {
        const next = { title: info.title || '', briefing: info.briefing || '', objective: info.objective || '' };
        if (next.title === this.missionInfo.title && next.briefing === this.missionInfo.briefing && next.objective === this.missionInfo.objective) return;
        this.missionInfo = next;
        this.render();
    }

    setView(v) {
        this.view = v === 'mission' ? 'mission' : 'log';
        this.collapsed = false;
        this.render();
        return this.view;
    }

    setBuildings(buildings = []) {
        this.buildings = Array.isArray(buildings) ? buildings : [];
        this.render();
    }

    getEntry(id) {
        return this.entries.find(e => e.id === id) || null;
    }

    cycleCorner() {
        const next = CORNERS[(CORNERS.indexOf(this.corner) + 1) % CORNERS.length];
        this.corner = next;
        storeCorner(next);
        this.applyCornerClass();
        this.render();
        return next;
    }

    setCorner(corner) {
        if (!CORNERS.includes(corner)) return this.corner;
        this.corner = corner;
        storeCorner(corner);
        this.applyCornerClass();
        this.render();
        return corner;
    }

    toggleCollapse() {
        this.collapsed = !this.collapsed;
        this.root?.classList?.toggle?.('collapsed', this.collapsed);
        this.render();
        return this.collapsed;
    }

    toggleFilter() {
        this.filter = this.filter === 'all' ? 'intel' : 'all';
        this.render();
        return this.filter;
    }

    toggleBuildings() {
        this.showBuildings = !this.showBuildings;
        this.render();
        return this.showBuildings;
    }

    applyCornerClass() {
        if (!this.root?.classList) return;
        for (const c of CORNERS) this.root.classList.toggle(`corner-${c}`, c === this.corner);
        this.root.classList.toggle('collapsed', !!this.collapsed);
    }

    push({
        text = '',
        cls = '',
        kind = 'system',
        round = 1,
        location = null,
        prefix = null,
        tag = null,
        suffix = '',
        dedupeKey = null
    } = {}) {
        const msg = String(text || '').trim();
        if (!msg) return null;
        if (dedupeKey) {
            const recent = this.entries.slice(-5);
            if (recent.some(e => e.round === round && e.dedupeKey === dedupeKey)) return null;
        }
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
            dedupeKey
        };
        this.entries.push(entry);
        if (this.entries.length > 120) this.entries.shift();
        this.render({ scrollToBottom: true });
        return entry;
    }

    visibleEntries() {
        return this.filter === 'intel' ? this.entries.filter(e => INTEL_KINDS.has(e.kind)) : this.entries;
    }

    toText() {
        const lines = [];
        if (this.buildings.length) {
            lines.push('SECTOR TAGS: ' + this.buildings.map(b => `${b.tag} (${b.storeys}F${b.objective ? ', OBJ' : ''})`).join(' · '));
        }
        for (const e of this.entries) {
            const est = e.location && e.estimated ? ' [~est]' : '';
            lines.push(`[R${e.round} · ${String(e.kind).toUpperCase()}] ${e.text}${est}`);
        }
        return lines.join('\n');
    }

    renderEntryHtml(e, compact = false) {
        const rd = `<span class="log-rd">R${e.round}</span>`;
        let body = '';
        if (e.prefix != null && e.tag) {
            const pill = `<span class="log-tag ${e.estimated ? 'est' : ''}">${esc(e.tag)}</span>`;
            body = `${esc(e.prefix)}${pill}${e.suffix ? esc(e.suffix) : ''}`;
        } else if (e.location?.tag && e.text.includes(e.location.tag)) {
            const idx = e.text.indexOf(e.location.tag);
            const pre = e.text.slice(0, idx), post = e.text.slice(idx + e.location.tag.length);
            body = `${esc(pre)}<span class="log-tag ${e.estimated ? 'est' : ''}">${esc(e.location.tag)}</span>${esc(post)}`;
        } else {
            body = esc(e.text);
        }
        const badge = e.location
            ? `<span class="log-ping" aria-hidden="true">${e.estimated ? '⌖~' : '⌖'}</span>`
            : '';
        if (e.location) {
            const label = e.location.phrase || e.location.tag;
            const tip = e.location.lastSeen
                ? `Zoom to last spotted location (${label})`
                : e.estimated
                    ? `Zoom to rough area (${label})`
                    : `Zoom to ${label}`;
            return `<button type="button" class="log-item clickable ${esc(e.kind)} ${esc(e.cls)}${compact ? ' latest' : ''}" data-act="focusLog" data-arg="${e.id}" title="${esc(tip)}">${rd}<span class="log-msg">${body}</span>${badge}</button>`;
        }
        return `<div class="log-item ${esc(e.kind)} ${esc(e.cls)}${compact ? ' latest' : ''}">${rd}<span class="log-msg">${body}</span></div>`;
    }

    render({ scrollToBottom = false } = {}) {
        if (!this.root) return;
        this.applyCornerClass();
        const visible = this.visibleEntries();
        const latestIntel = [...this.entries].reverse().find(e => e.location) || this.entries.at(-1) || null;
        const intelCount = this.entries.filter(e => INTEL_KINDS.has(e.kind)).length;
        const sitesHtml = this.showBuildings && this.buildings.length
            ? `<div class="chatlog-sites">${this.buildings.map(b => `<button type="button" class="site-chip ${b.objective ? 'obj' : ''}" data-act="focusBuilding" data-arg="${esc(b.id)}" title="Zoom to ${esc(b.tag)} (${b.storeys} storey${b.storeys === 1 ? '' : 's'})">${esc(b.tag)}</button>`).join('')}</div>`
            : '';
        const listHtml = visible.length
            ? visible.map(e => this.renderEntryHtml(e)).join('')
            : '<div class="log-empty">Awaiting field observations…</div>';
        const m = this.missionInfo || {};
        const missionHtml = `<div class="chatlog-mission">
            ${m.title ? `<h4>${esc(m.title)}</h4>` : ''}
            ${m.objective ? `<p class="mission-obj"><b>Objective:</b> ${esc(m.objective)}</p>` : ''}
            ${m.briefing ? `<p class="mission-brief">${esc(m.briefing)}</p>` : ''}
            ${!m.title && !m.objective && !m.briefing ? '<div class="log-empty">No briefing available.</div>' : ''}
        </div>`;

        this.root.innerHTML = `
            <div class="chatlog-head">
                <span class="chatlog-title">OBSERVATIONS <small>${intelCount || visible.length}</small></span>
                <div class="chatlog-tools">
                    <button type="button" data-act="logMission" class="${this.view === 'mission' ? 'on' : ''}" title="Show mission objective and briefing">Mission</button>
                    ${this.buildings.length ? `<button type="button" data-act="logBuildings" class="${this.showBuildings ? 'on' : ''}" title="Show/hide tagged buildings">Sites</button>` : ''}
                    <button type="button" data-act="logFilter" class="${this.filter === 'intel' ? 'on' : ''}" title="Show intel &amp; spotted activity only">${this.filter === 'intel' ? 'Intel' : 'All'}</button>
                    <button type="button" data-act="logCorner" title="Move panel corner (now: ${CORNER_TITLE[this.corner]})">${CORNER_GLYPH[this.corner]}</button>
                    <button type="button" data-act="logCopy" title="Copy observation log">Copy</button>
                    <button type="button" data-act="logToggle" title="${this.collapsed ? 'Expand log' : 'Minimize log'}">${this.collapsed ? '+' : '−'}</button>
                </div>
            </div>
            ${sitesHtml}
            <div class="chatlog-body">${this.view === 'mission' ? missionHtml : listHtml}</div>
            ${this.collapsed && latestIntel ? `<div class="chatlog-ticker">${this.renderEntryHtml(latestIntel, true)}</div>` : ''}`;

        if (scrollToBottom && !this.collapsed) {
            const body = this.root.querySelector?.('.chatlog-body');
            if (body) body.scrollTop = body.scrollHeight;
        }
    }
}
