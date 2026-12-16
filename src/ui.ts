// The HUD: who is here, what you hold, what was just built. Plain DOM over the canvas; ?hud=0 hides it.
import * as THREE from 'three/webgpu';
import { PIECES, type PieceKind } from '../shared/village';
import { GROUND_Y } from './scene/globe';
import type { Cursor, Me, Piece, Villager } from './net';

const ICON: Record<PieceKind, string> = {
  cottage: '<path d="M4 11 12 4l8 7v9H4z"/><path d="M10 20v-5h4v5"/>',
  pine: '<path d="M12 3 6 11h3l-4 6h14l-4-6h3z"/><path d="M12 17v4"/>',
  lamp: '<path d="M12 21V9"/><path d="M9 9h6l-1-4h-4z"/><path d="M9 21h6"/>',
  snowman: '<circle cx="12" cy="16" r="5"/><circle cx="12" cy="7.5" r="3.5"/>',
  fence: '<path d="M5 6v14M12 6v14M19 6v14M3 10h18M3 15h18"/>',
  bakery: '<path d="M3 11 12 4l9 7v9H3z"/><path d="M6 13h12l-1 3H7z"/>',
  chapel: '<path d="M12 2v4M10 4h4"/><path d="M8 11l4-4 4 4v10H8z"/><path d="M3 21V14l5-3M21 21v-7l-5-3"/>',
  clocktower: '<path d="M8 21V8l4-5 4 5v13z"/><circle cx="12" cy="11" r="2.2"/>',
};

const NAMES: Record<PieceKind, string> = {
  cottage: 'a cottage', pine: 'a pine', lamp: 'a lamp', snowman: 'a snowman',
  fence: 'a fence', bakery: 'the bakery', chapel: 'a chapel', clocktower: 'a clock tower',
};

export function createHud(who: Me) {
  const root = document.getElementById('hud')!;
  const tray = root.querySelector<HTMLDivElement>('#tray')!;
  const toastEl = root.querySelector<HTMLDivElement>('#toast')!;
  const feed = root.querySelector<HTMLOListElement>('#feed')!;
  const people = root.querySelector<HTMLDivElement>('#people')!;
  const count = root.querySelector<HTMLSpanElement>('#count')!;
  const next = root.querySelector<HTMLSpanElement>('#next')!;
  const tags = document.getElementById('tags')!;
  const nameEl = root.querySelector<HTMLButtonElement>('#me')!;
  const mayorEl = root.querySelector<HTMLElement>('#mayor')!;
  let mayorId = '';

  let pickCb: (k: PieceKind) => void = () => {};
  let rotateCb = () => {};
  let shakeCb = () => {};
  let total = 0;
  let current: PieceKind = 'cottage';
  const hues = new Map<string, number>([[who.id, who.hue]]);
  const names = new Map<string, string>([[who.id, who.name]]);

  nameEl.textContent = who.name;
  nameEl.style.setProperty('--hue', String(who.hue));
  nameEl.addEventListener('click', () => {
    const v = prompt('Your villager name', who.name)?.trim();
    if (!v) return;
    who.name = v.slice(0, 24);
    (new URLSearchParams(location.search).get('guest') === '1' ? sessionStorage : localStorage).setItem('sgv.name', who.name);
    nameEl.textContent = who.name;
  });

  const buttons = new Map<PieceKind, HTMLButtonElement>();
  PIECES.forEach((p, i) => {
    const b = document.createElement('button');
    b.className = 'piece';
    b.innerHTML = `<svg viewBox="0 0 24 24">${ICON[p.kind]}</svg><span>${p.label}</span><kbd>${i + 1}</kbd><em></em>`;
    b.addEventListener('click', () => pick(p.kind));
    tray.insertBefore(b, tray.querySelector('.tools'));
    buttons.set(p.kind, b);
  });
  root.querySelector('#rotate')!.addEventListener('click', () => rotateCb());
  root.querySelector('#shake')!.addEventListener('click', () => shakeCb());

  function pick(k: PieceKind) {
    const def = PIECES.find((p) => p.kind === k)!;
    if (total < def.unlockAt) return toast(`${def.label} unlocks at ${def.unlockAt} pieces`);
    current = k;
    for (const [kind, b] of buttons) b.classList.toggle('on', kind === k);
    pickCb(k);
  }
  buttons.get('cottage')!.classList.add('on');

  let toastTimer = 0;
  function toast(text: string) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  const tagEls = new Map<string, HTMLDivElement>();
  const v = new THREE.Vector3();
  const puffEls: HTMLDivElement[] = [];

  return {
    hide() {
      root.hidden = true;
      tags.hidden = true;
    },
    ready() {
      document.body.classList.add('ready');
    },
    pick,
    toast,
    placed() {
      buttons.get(current)?.animate([{ transform: 'scale(0.92)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
    },
    onPick: (cb: (k: PieceKind) => void) => (pickCb = cb),
    onRotate: (cb: () => void) => (rotateCb = cb),
    onShake: (cb: () => void) => (shakeCb = cb),
    hueOf: (id: string) => hues.get(id) ?? 200,
    setTotals(t: number, _counts: Record<PieceKind, number>) {
      total = t;
      count.textContent = t.toLocaleString();
      const upcoming = PIECES.find((p) => p.unlockAt > t);
      next.textContent = upcoming ? `${upcoming.label} unlocks at ${upcoming.unlockAt}` : 'Every piece unlocked';
      for (const p of PIECES) {
        const b = buttons.get(p.kind)!;
        const locked = t < p.unlockAt;
        b.classList.toggle('locked', locked);
        b.querySelector('em')!.textContent = locked ? String(p.unlockAt) : '';
      }
    },
    /** Shows the newest proclamation; a fresh one (not the one already there on load) gets a little flourish. */
    setMayor(p: { id: string; text: string; total: number } | undefined) {
      if (!p || p.id === mayorId) return;
      const fresh = mayorId !== '';
      mayorId = p.id;
      mayorEl.querySelector('p')!.textContent = p.text;
      mayorEl.querySelector('small span')!.textContent = ` \u00b7 at ${p.total} pieces`;
      mayorEl.hidden = false;
      if (fresh) {
        mayorEl.animate(
          [{ opacity: 0, transform: 'translateY(-8px) scale(0.98)' }, { opacity: 1, transform: 'none' }],
          { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' },
        );
        toast('The Mayor has spoken');
      }
    },
    setVillagers(list: Villager[]) {
      const online = list.filter((u) => u.online);
      for (const u of list) {
        hues.set(u.id, u.hue);
        names.set(u.id, u.name);
      }
      people.innerHTML = '';
      const shown = online.slice(0, 6);
      for (const u of shown) {
        const d = document.createElement('span');
        d.className = 'face';
        d.style.setProperty('--hue', String(u.hue));
        d.title = u.id === who.id ? `${u.name} (you)` : u.name;
        d.textContent = u.name.split(' ').map((w) => w[0]).join('').slice(0, 2);
        people.appendChild(d);
      }
      const label = document.createElement('span');
      label.className = 'online';
      label.textContent = online.length === 1 ? 'just you here' : `${online.length} villagers here`;
      people.appendChild(label);
    },
    setFeed(rows: Piece[]) {
      const recent = rows.filter((r) => !r.id.startsWith('pending:')).sort((a, b) => b.at - a.at).slice(0, 4);
      feed.innerHTML = '';
      for (const r of recent) {
        const li = document.createElement('li');
        li.style.setProperty('--hue', String(hues.get(r.mine) ?? 200));
        li.innerHTML = `<b></b> built ${NAMES[r.kind]}`;
        li.querySelector('b')!.textContent = r.mine === who.id ? 'You' : r.by;
        feed.appendChild(li);
      }
    },
    drawCursors(live: Map<string, Cursor>, camera: THREE.Camera) {
      for (const [stream, c] of live) {
        const id = stream.split(':')[0];
        let el = tagEls.get(stream);
        if (!el) {
          el = document.createElement('div');
          el.className = 'tag';
          tags.appendChild(el);
          tagEls.set(stream, el);
        }
        el.textContent = names.get(id) ?? 'A villager';
        el.style.setProperty('--hue', String(hues.get(id) ?? 200));
        v.set(c.x, GROUND_Y + 1.3, c.z).project(camera);
        el.style.transform = `translate(${((v.x + 1) / 2) * innerWidth}px, ${((1 - v.y) / 2) * innerHeight}px) translate(-50%, -100%)`;
        el.hidden = v.z > 1;
      }
      for (const [stream, el] of tagEls) {
        if (!live.has(stream)) {
          el.remove();
          tagEls.delete(stream);
        }
      }
    },
    puffs(list: { at: number; x: number; z: number }[], now: number, camera: THREE.Camera) {
      while (puffEls.length < list.length) {
        const el = document.createElement('div');
        el.className = 'puff';
        tags.appendChild(el);
        puffEls.push(el);
      }
      puffEls.forEach((el, i) => {
        const p = list[i];
        el.hidden = !p;
        if (!p) return;
        const k = (now - p.at) / 0.8;
        v.set(p.x, GROUND_Y + 0.1, p.z).project(camera);
        el.style.transform = `translate(${((v.x + 1) / 2) * innerWidth}px, ${((1 - v.y) / 2) * innerHeight}px) translate(-50%, -50%) scale(${0.4 + k * 1.4})`;
        el.style.opacity = String(Math.max(0, 0.9 - k));
      });
    },
  };
}
