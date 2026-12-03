const state = {
  manifest: null,
  loadedPages: 0,
  updates: [],
  filter: 'all',
  loadingMore: false,
};

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function relTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const diffS = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if (diffS < 60) return `${diffS}s ago`;
  if (diffS < 3600) return `${Math.floor(diffS / 60)}m ago`;
  if (diffS < 86400) return `${Math.floor(diffS / 3600)}h ago`;
  return d.toISOString().slice(0, 16).replace('T', ' ') + 'Z';
}

function renderHeroChart(bars) {
  const wrap = document.getElementById('hero-chart');
  if (!bars || !bars.length) {
    wrap.innerHTML = '<p class="mono-muted">No benchmark bars yet.</p>';
    return;
  }
  const w = Math.max(420, wrap.clientWidth || 520);
  const rowH = 30;
  const labelW = 175;
  const rightPad = 62;
  const chartW = Math.max(120, w - labelW - rightPad);
  const h = bars.length * rowH + 16;
  const maxVal = Math.max(...bars.map(b => b.value), 1);

  const rows = bars.map((b, i) => {
    const y = i * rowH + 6;
    const bw = Math.max(3, (b.value / maxVal) * chartW);
    const fill = b.kind === 'warm' ? '#F2601F' : '#2AA3AF';
    const valStr = `${b.value.toFixed(2)}s`;
    return `
      <g class="bar-row">
        <text x="${labelW - 10}" y="${y + 15}" text-anchor="end" fill="#E8E6DF" font-family="Martian Mono, monospace" font-size="10.5">${esc(b.label)}</text>
        <rect x="${labelW}" y="${y + 3}" width="${chartW}" height="15" rx="4" fill="#18201D" />
        <rect x="${labelW}" y="${y + 3}" width="${bw.toFixed(1)}" height="15" rx="4" fill="${fill}" />
        <text x="${labelW + bw + 6}" y="${y + 15}" fill="${b.kind === 'warm' ? '#F2601F' : '#8C948F'}" font-family="Martian Mono, monospace" font-size="10.5">${valStr}</text>
      </g>
    `;
  }).join('');

  wrap.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Median latency bars">${rows}</svg>`;
}

function renderAccuracyChart(bars) {
  const wrap = document.getElementById('accuracy-chart');
  if (!wrap) return;
  if (!bars || !bars.length) {
    wrap.innerHTML = '<p class="mono-muted">No accuracy data yet.</p>';
    return;
  }
  const w = Math.max(420, wrap.clientWidth || 520);
  const rowH = 30;
  const labelW = 175;
  const rightPad = 112;
  const chartW = Math.max(110, w - labelW - rightPad);
  const h = bars.length * rowH + 16;

  const rows = bars.map((b, i) => {
    const y = i * rowH + 6;
    const total = Math.max(1, b.total || 1);
    const passW = (b.passed / total) * chartW;
    const faW = ((b.fa || 0) / total) * chartW;
    const pct = Math.round((b.passed / total) * 100);
    const faTag = (b.fa || 0) > 0 ? ` · ${b.fa} FA` : ' · 0 FA';
    const textCol = (b.fa || 0) > 0 ? '#FF4D4D' : '#3FAE66';
    return `
      <g class="bar-row">
        <text x="${labelW - 10}" y="${y + 15}" text-anchor="end" fill="#E8E6DF" font-family="Martian Mono, monospace" font-size="10.5">${esc(b.label)}</text>
        <rect x="${labelW}" y="${y + 3}" width="${chartW}" height="15" rx="4" fill="#18201D" />
        ${passW > 0 ? `<rect x="${labelW}" y="${y + 3}" width="${passW.toFixed(1)}" height="15" rx="4" fill="#3FAE66" />` : ''}
        ${faW > 0 ? `<rect x="${(labelW + passW).toFixed(1)}" y="${y + 3}" width="${faW.toFixed(1)}" height="15" rx="2" fill="#FF4D4D" />` : ''}
        <text x="${labelW + chartW + 8}" y="${y + 15}" fill="${textCol}" font-family="Martian Mono, monospace" font-size="10.5">${pct}% (${b.passed}/${total})${faTag}</text>
      </g>
    `;
  }).join('');

  wrap.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Accuracy bars">${rows}</svg>`;
}

function renderKpis(kpis) {
  const strip = document.getElementById('kpi-strip');
  strip.innerHTML = (kpis || []).map(k => `
    <div class="kpi-tile">
      <div class="kpi-num ${esc(k.accent || '')}">${esc(k.value)}</div>
      <div class="kpi-label">${esc(k.label)}</div>
      <div class="kpi-src">${esc(k.source || '')}</div>
    </div>
  `).join('');
}

function renderMiniGraphic(g) {
  if (!g) return '';
  if (g.type === 'bars' && Array.isArray(g.items)) {
    const maxV = Math.max(...g.items.map(x => x.value), 0.1);
    const h = g.items.length * 22 + 6;
    const rows = g.items.map((it, idx) => {
      const y = idx * 22 + 4;
      const bw = Math.max(4, (it.value / maxV) * 110);
      const fill = it.kind === 'warm' ? '#F2601F' : it.kind === 'ok' ? '#3FAE66' : '#2AA3AF';
      return `
        <text x="0" y="${y + 11}" fill="#8C948F" font-family="Martian Mono, monospace" font-size="10">${esc(it.label)}</text>
        <rect x="74" y="${y + 2}" width="${bw.toFixed(1)}" height="11" rx="3" fill="${fill}" />
        <text x="${74 + bw + 6}" y="${y + 11}" fill="#E8E6DF" font-family="Martian Mono, monospace" font-size="10">${esc(it.display || it.value)}</text>
      `;
    }).join('');
    return `<div class="mini-graphic"><svg width="235" height="${h}" viewBox="0 0 235 ${h}">${rows}</svg></div>`;
  }
  if (g.type === 'pass_bar') {
    const total = Math.max(1, g.total || 1);
    const passW = Math.round(((g.passed || 0) / total) * 200);
    const failW = 200 - passW;
    return `
      <div class="mini-graphic">
        <div class="mono-muted" style="margin-bottom:6px">${esc(g.label || 'Pass rate')}: ${g.passed}/${g.total}</div>
        <svg width="200" height="12" viewBox="0 0 200 12">
          <rect x="0" y="0" width="${passW}" height="12" rx="3" fill="#3FAE66" />
          ${failW > 0 ? `<rect x="${passW}" y="0" width="${failW}" height="12" rx="3" fill="#FF4D4D" />` : ''}
        </svg>
      </div>
    `;
  }
  return '';
}

function renderFeed() {
  const list = document.getElementById('feed-list');
  const filtered = state.filter === 'all'
    ? state.updates
    : state.updates.filter(u => u.category === state.filter);

  const total = state.manifest ? state.manifest.total_updates : state.updates.length;
  document.getElementById('feed-count').textContent = `${filtered.length} shown of ${total} updates`;

  if (!filtered.length) {
    list.innerHTML = '<div class="panel"><p class="mono-muted">No updates in this category yet.</p></div>';
  } else {
    list.innerHTML = filtered.map(u => {
      const chips = (u.metrics || []).map(m =>
        `<span class="metric-chip ${esc(m.tone || '')}">${esc(m.label)}: ${esc(m.value)}</span>`
      ).join('');
      return `
        <article class="update-card">
          <div>
            <div class="update-meta">
              <span class="badge badge-${esc(u.category || 'milestone')}">${esc(u.category || 'update')}</span>
              ${u.commit ? `<span class="mono-tag">${esc(u.commit)}</span>` : ''}
              <span class="mono-muted" title="${esc(u.timestamp)}">${esc(relTime(u.timestamp))}</span>
            </div>
            <h3 class="update-title">${esc(u.title)}</h3>
            <p class="update-body">${esc(u.summary)}</p>
            ${chips ? `<div class="update-metrics">${chips}</div>` : ''}
          </div>
          ${renderMiniGraphic(u.graphic)}
        </article>
      `;
    }).join('');
  }

  const wrap = document.getElementById('load-more-wrap');
  const btn = document.getElementById('load-more-btn');
  const totalPages = state.manifest ? state.manifest.pages.length : 0;
  if (state.loadedPages < totalPages) {
    wrap.hidden = false;
    const rem = Math.max(0, total - state.updates.length);
    btn.disabled = state.loadingMore;
    btn.textContent = state.loadingMore ? 'Loading…' : `Load more updates (${rem} older)`;
  } else {
    wrap.hidden = true;
  }
}

async function fetchJson(url) {
  const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function loadNextPage() {
  if (!state.manifest || state.loadingMore) return;
  if (state.loadedPages >= state.manifest.pages.length) return;
  state.loadingMore = true;
  renderFeed();
  try {
    const pageFile = state.manifest.pages[state.loadedPages];
    const items = await fetchJson(pageFile);
    state.updates.push(...items);
    state.loadedPages += 1;
  } finally {
    state.loadingMore = false;
    renderFeed();
  }
}

async function init(reset = true) {
  try {
    const manifest = await fetchJson('data/manifest.json');
    state.manifest = manifest;
    document.getElementById('commit-tag').textContent = manifest.commit || '—';
    document.getElementById('last-updated').textContent = `Updated ${relTime(manifest.updated_at)}`;
    document.getElementById('active-focus').textContent = manifest.active_focus || '—';
    document.getElementById('spend-tag').textContent = manifest.spend_summary || '—';
    if (manifest.hero_subtitle) {
      document.getElementById('hero-subtitle').textContent = manifest.hero_subtitle;
    }
    if (manifest.acc_subtitle) {
      const el = document.getElementById('acc-subtitle');
      if (el) el.textContent = manifest.acc_subtitle;
    }
    renderHeroChart(manifest.hero_bars || []);
    renderAccuracyChart(manifest.accuracy_bars || []);
    renderKpis(manifest.kpis || []);

    if (reset) {
      state.loadedPages = 0;
      state.updates = [];
      await loadNextPage();
    }
  } catch (err) {
    document.getElementById('last-updated').textContent = `Sync error: ${err.message}`;
  }
}

document.getElementById('refresh-btn').addEventListener('click', () => init(true));
document.getElementById('load-more-btn').addEventListener('click', () => loadNextPage());
document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.filter = btn.dataset.filter;
    renderFeed();
  });
});

window.addEventListener('resize', () => {
  if (state.manifest) {
    renderHeroChart(state.manifest.hero_bars || []);
    renderAccuracyChart(state.manifest.accuracy_bars || []);
  }
});

init(true);
setInterval(() => init(true), 60000);
