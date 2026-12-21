import { swatch } from './look-ideas.js';

const labels = ['Sinistra', 'Alto', 'Destra', 'Basso', 'Accento'];

export const SHADER_STUDIES = ['immersivo', 'panorama', 'arsenale', 'galleria'];

export function shaderHero({ def, item, name, crumbs, esc, img, study }) {
  const icon = img(def.displayProperties?.icon);
  const tier = def.inventory?.tierTypeName;
  const collectible = item?.collectible;
  const source = collectible?.source?.replace(/^Fonte:\s*/i, '');
  const iconImage = icon ? `<img src="${esc(icon)}" alt="" width="36" height="36">` : '';
  const intro = `<div class="sh-intro">
        <div class="sh-type">${iconImage}<span>Shader${tier ? ` · ${esc(tier)}` : ''}</span></div>
        <h1 id="shader-title">${esc(name)}</h1>
        ${def.flavorText ? `<blockquote>${esc(def.flavorText)}</blockquote>` : ''}
        ${source ? `<dl class="sh-source"><dt>Come ottenerlo</dt><dd>${esc(source)}</dd></dl>` : ''}
      </div>`;
  const specimen = `<div class="sh-plate"></div>
       <div class="sh-face">
         ${labels.slice(0, 4).map((_, i) => `<div class="sh-facet" data-color="${i}"></div>`).join('')}
       </div>
       <div class="sh-core" data-color="4"></div>`;
  const stage = `<div class="sh-stage">
        <p class="sh-stage-label">Studio cromatico</p>
        ${icon ? `<img class="sh-preview-icon" src="${esc(icon)}" alt="" width="96" height="96">` : ''}
        <div class="sh-specimen" aria-hidden="true" hidden>${specimen}</div>
        <p class="sh-stage-note" hidden>Colori campionati dall’icona</p>
      </div>`;
  const palette = `<section class="sh-palette" aria-labelledby="shader-palette-title">
      <div class="sh-palette-head">
        <h2 id="shader-palette-title">Palette</h2>
        <div class="sh-actions" hidden>
          <button type="button" data-sh-reset hidden>Palette completa</button>
          <button type="button" data-sh-copy>Copia HEX</button>
        </div>
      </div>
      <div class="sh-swatches"></div>
      <p class="sh-message" role="status">${icon ? 'Caricamento dei colori…' : 'Palette non disponibile.'}</p>
    </section>`;
  // https://www.reddit.com/r/DestinyFashion/comments/c06uj8/ (https://imgur.com/gallery/vluETJS)
  const photo = String(def.hash) === '2224920149' ? '/gambit-steel.jpg' : '';
  const shot = photo ? `<button class="sh-shot" aria-label="Ingrandisci anteprima in gioco">
    <img src="${photo}" alt="${esc(name)} sull’armatura di un Titano"><span>Anteprima in gioco</span></button>
    <dialog class="sh-zoom" aria-label="Anteprima in gioco"><img src="${photo}" alt="Titano con ${esc(name)}"><button aria-label="Chiudi">×</button></dialog>` : stage;
  const info = `<div class="sh-info">${intro}${palette}</div>`;
  const related = `<section class="sh-related"><header><h2>Shader simili per colore</h2><a href="#/s/estetica/shader">Tutti gli shader →</a></header>
    <div class="sh-matches">Caricamento…</div></section>`;
  if (study === 'immersivo') {
    const lights = palette.replace('</h2>', '</h2><p class="sh-palette-hint">Passa sopra un colore per illuminare la scena · clic per copiarlo</p>');
    // Ada-1 at her Loom in the Tower annex, from her vendor definition (DestinyVendorDefinition 350061650).
    const loom = img('/img/destiny_content/factions/vendors/tower_annex_ada_1.jpg');
    return `<section class="sh-scene">
      <div class="sh-art" aria-hidden="true"><img src="${esc(loom)}" alt=""></div>
      <p class="sh-art-caption">Ada-1 al Telaio · Torre</p>
      <div class="sh-copy"><nav class="crumbs" aria-label="Percorso">${crumbs}</nav>${intro}${lights}</div>
    </section>${related}`;
  }
  const layouts = {
    panorama: `<section class="sh-layout">${intro}${shot}</section>${palette}`,
    arsenale: `<section class="sh-layout">${shot}${info}</section>`,
    galleria: `<section class="sh-layout">${info}${shot}</section>`
  };
  return `<nav class="crumbs" aria-label="Percorso">${crumbs}</nav>
    ${layouts[study] || `<section class="sh-hero">${intro}${stage}</section>${palette}`}
    <section class="sh-related"><header><h2>Shader simili per colore</h2><a href="#/s/estetica/shader">Tutti gli shader →</a></header>
    <div class="sh-matches">Caricamento…</div></section>`;
}

export async function wireShaderPalette(root, ctx) {
  const dialog = root.querySelector('dialog');
  root.querySelector('.sh-shot')?.addEventListener('click', () => dialog.showModal());
  dialog?.addEventListener('click', () => dialog.close());
  const icon = root.querySelector('.sh-type img');
  if (!icon) { root.querySelector('.sh-related').hidden = true; return; }
  const { hex } = await swatch(icon.src);
  if (!root.isConnected) return;

  const message = root.querySelector('.sh-message');
  if (!hex) {
    root.querySelector('.sh-related').hidden = true;
    message.textContent = 'Palette non disponibile.';
    return;
  }

  const specimen = root.querySelector('.sh-specimen');
  const swatches = root.querySelector('.sh-swatches');
  const reset = root.querySelector('[data-sh-reset]');
  const copy = root.querySelector('[data-sh-copy]');
  const note = root.querySelector('.sh-stage-note');
  let active = -1;
  const updateRelated = relatedShaders(root, ctx, hex, () => active);

  hex.forEach((color, i) => root.style.setProperty(`--sh-c${i}`, color));
  root.style.setProperty('--sh-glow', glow(hex[4]));
  root.style.setProperty('--sh-accent', `color-mix(in srgb, ${hex[4]} 45%, #eaf5ee)`);
  swatches.innerHTML = hex.map((color, i) => `<button type="button" class="sh-swatch" aria-pressed="false" style="--ink:${color}">
    <i aria-hidden="true"></i><span>${labels[i]}<code>${color}</code></span>
  </button>`).join('');

  const buttons = [...swatches.querySelectorAll('button')];
  const facets = [...root.querySelectorAll('[data-color]')];
  const show = (index) => {
    active = index === active ? -1 : index;
    specimen?.classList.toggle('is-isolated', active >= 0);
    facets.forEach(facet => facet.classList.toggle('is-active', Number(facet.dataset.color) === active));
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === active)));
    reset.hidden = active < 0;
    updateRelated();
    if (note) note.textContent = active < 0 ? 'Colori campionati dall’icona' : `${labels[active]} · ${hex[active]}`;
    root.style.setProperty('--sh-glow', glow(hex[active < 0 ? 4 : active]));
    message.textContent = '';
  };

  buttons.forEach((button, i) => button.addEventListener('click', () => show(i)));
  if (root.classList.contains('sh-immersivo')) {
    // Hovering a light relights the scene; leaving falls back to the pinned colour.
    const relight = i => root.style.setProperty('--sh-glow', glow(hex[i]));
    const settle = () => relight(active < 0 ? 4 : active);
    buttons.forEach((button, i) => {
      button.addEventListener('pointerenter', () => relight(i));
      button.addEventListener('focus', () => relight(i));
      button.addEventListener('pointerleave', settle);
      button.addEventListener('blur', settle);
      button.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(hex[i]);
          message.textContent = `${labels[i]} ${hex[i]} copiato.`;
        } catch { /* the hex stays visible under each light */ }
      });
    });
  }
  reset.addEventListener('click', () => {
    const previous = active;
    show(-1);
    buttons[previous]?.focus();
  });
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(hex.join(', '));
      message.textContent = 'Palette copiata.';
    } catch {
      message.textContent = 'Copia non riuscita. I codici sono visibili sotto i colori.';
    }
  });

  if (specimen) {
    root.querySelector('.sh-preview-icon').hidden = true;
    specimen.hidden = note.hidden = false;
  }
  root.querySelector('.sh-actions').hidden = false;
  message.textContent = '';
}

// Same five samples as swatch(), cached by item hash to avoid downloading every icon.
const rgb = hex => hex.match(/[a-f0-9]{2}/gi).map(v => parseInt(v, 16));
const distance = (a,b) => Math.hypot(...a.map((v,i) => v-b[i]));
const nearest = (color, palette) => Math.min(...palette.map(c => distance(color,c)));
const difference = (a,b) => a.reduce((score,c) => score + nearest(c,b),0);

function relatedShaders(root, {api,img,esc,study,id}, hex, active) {
  const box = root.querySelector('.sh-matches');
  const current = hex.map(rgb);
  let entries = [];
  function render() {
    if (!entries.length || !root.isConnected) return;
    const index = active();
    for (const entry of entries) {
      const colors = entry.colors;
      entry.score = index < 0
        ? difference(current,colors) + difference(colors,current) + nearest(current[4], colors)
        : nearest(current[index],colors);
    }
    const route = study ? '#/shader/' + study : '#/d/DestinyInventoryItemDefinition';
    box.innerHTML = entries.sort((a,b) => a.score-b.score).slice(0,6).map(({row,tones}) =>
      `<a class="sh-match" href="${route}/${row.id}"><b><img src="${esc(img(row.icon))}" alt="">${esc(row.name)}</b>
       <span aria-hidden="true">${tones.map(t => `<i style="background:#${t}"></i>`).join('')}</span></a>`).join('');
  }
  async function load() {
    const page = offset => api('section/estetica?tab=shader&typeName=Shader&limit=500&sort=name&offset=' + offset);
    const [colors, first] = await Promise.all([fetch('/shader-colors.json').then(r=>r.json()),page(0)]);
    const rows = first.rows;
    while (rows.length < first.total) {
      const next = await page(rows.length);
      if (!next.rows.length) break;
      rows.push(...next.rows);
    }
    entries = await Promise.all(rows.filter(row => String(row.id)!==String(id) && row.icon).map(async row => {
      const tones = colors[row.id]?.match(/.{6}/g) || (await swatch(img(row.icon))).hex?.map(c => c.slice(1));
      return tones && {row,tones,colors:tones.map(rgb)};
    }));
    entries = entries.filter(Boolean);
    if (!entries.length) throw Error();
    render();
  }
  load().catch(() => {box.textContent = 'Shader simili non disponibili.';});
  return render;
}

// A near-black palette colour would switch the scene off: keep the hue, lift it to a usable light.
function glow(hex) {
  let [r, g, b] = rgb(hex).map(v => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const h = !d ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return `hsl(${Math.round(h * 60 + 360) % 360} ${Math.round(Math.max(s, .12) * 100)}% ${Math.round(Math.max(l, .4) * 100)}%)`;
}
