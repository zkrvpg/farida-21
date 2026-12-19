/* Xotiralar muzeyi — 3D zal va unda yuradigan odamcha. Suratlar PHOTOS ro'yxatida:
   src: rasm fayli, video: video fayli; oxirgi element to'rdagi katta ramkaga osiladi. */
window.PHOTOS = window.PHOTOS || [
  { src: "photos/1.jpg" },
  { src: "photos/2.jpg" },
  { src: "photos/4.jpg" },
  { src: "photos/5.jpg" },
  { src: "photos/6.jpg" },
  { src: "photos/7.jpg" },
  { video: "photos/video.mp4" },
  { src: "photos/8.jpg" },
  { src: "photos/3.jpg" }          // oxirgisi to'rdagi katta ramkaga
];

window.Museum = (() => {
  let videos = [], started = false, running = false, T, renderer, scene, camera, frames = [];
  let yaw = 0, pitch = 0, pos, keys = {}, joy = { x: 0, y: 0 }, last = 0;
  const W = 6, L = 12, H = 4.6;           // half-width, half-length, height
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.anisotropy = 4; return t;
  }

  function placeholder(i, label) {
    return canvasTex(512, 640, (g, w, h) => {
      const hues = [350, 8, 340, 20, 355, 330, 12, 345, 0];
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, `hsl(${hues[i % 9]},62%,34%)`); gr.addColorStop(1, `hsl(${hues[i % 9] + 10},70%,16%)`);
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(242,211,162,.35)'; g.lineWidth = 3;
      for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(w / 2, h * .42, 40 + k * 34, 0, 7); g.stroke(); }
      g.fillStyle = '#f2d3a2'; g.textAlign = 'center';
      g.font = '600 46px Manrope, sans-serif'; g.fillText(label, w / 2, h * .8);
      g.font = '28px Manrope, sans-serif'; g.globalAlpha = .7; g.fillText('surat shu yerga', w / 2, h * .87);
    });
  }

  function textCard(text) {
    return canvasTex(512, 640, (g, w, h) => {
      g.fillStyle = '#4a0710'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f2d3a2'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '800 150px Manrope, sans-serif'; g.globalAlpha = .18; g.fillText('21', w / 2, h * .3); g.globalAlpha = 1;
      g.font = '64px "Great Vibes", cursive';
      const words = text.split(' '), lines = []; let line = '';
      for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > w - 70) { lines.push(line); line = wd; } else line = t; }
      lines.push(line);
      lines.forEach((l, k) => g.fillText(l, w / 2, h * .58 + (k - (lines.length - 1) / 2) * 74));
    });
  }

  function addFrame(i, p, x, z, ry, big) {
    const grp = new T.Group(); grp.position.set(x, 2.05, z); grp.rotation.y = ry;
    const maxW = big ? 2.8 : 1.5, maxH = big ? 2.5 : 1.7;
    const photoMat = new T.MeshBasicMaterial({ map: p.text ? textCard(p.text) : placeholder(i, 'Xotira ' + (i + 1)) });
    const photo = new T.Mesh(new T.PlaneGeometry(1, 1), photoMat);
    const frame = new T.Mesh(new T.BoxGeometry(1, 1, .08), new T.MeshLambertMaterial({ color: 0xc9965a, emissive: 0x3a2410 }));
    const mat = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshLambertMaterial({ color: 0xfff4e6 }));
    frame.position.z = -.02; mat.position.z = .025; photo.position.z = .03;
    grp.add(frame, mat, photo);
    function fit(aspect) {
      let w = maxW, h = w / aspect; if (h > maxH) { h = maxH; w = h * aspect; }
      photo.scale.set(w, h, 1); mat.scale.set(w + .2, h + .2, 1); frame.scale.set(w + .36, h + .36, 1);
    }
    fit(512 / 640);
    if (p.video) {
      const v = document.createElement('video');
      v.src = p.video; v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
      v.addEventListener('loadeddata', () => { const t = new T.VideoTexture(v); photoMat.map = t; photoMat.needsUpdate = true; fit(v.videoWidth / v.videoHeight); }, { once: true });
      videos.push(v);
    }
    if (p.src) new T.TextureLoader().load(p.src, t => { t.anisotropy = 4; photoMat.map = t; photoMat.needsUpdate = true; fit(t.image.width / t.image.height); });
    // light pool on the wall
    const glow = new T.Mesh(new T.PlaneGeometry(3.4, 3.6), new T.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    glow.position.set(0, .5, -.035); grp.add(glow);
    photo.userData = { i, p, photoMat };
    frames.push(photo); scene.add(grp);
  }

  let glowTex, hero, parts = {}, face = 0, phase = 0;
  function makeHero() {
    const g = new T.Group(), M = c => new T.MeshLambertMaterial({ color: c });
    const skin = M(0xd9a890), hair = M(0x4a2616), sweater = M(0x8c1324), jeans = M(0x1e2a4a), shoe = M(0xf4efe8);
    const limb = (r1, r2, len, mat, x, y) => {           // pivot at the top
      const piv = new T.Group(); piv.position.set(x, y, 0);
      const m = new T.Mesh(new T.CylinderGeometry(r1, r2, len, 12), mat); m.position.y = -len / 2; piv.add(m); g.add(piv); return piv;
    };
    parts.legL = limb(.075, .065, .78, jeans, -.1, .8); parts.legR = limb(.075, .065, .78, jeans, .1, .8);
    for (const L of [parts.legL, parts.legR]) { const s = new T.Mesh(new T.BoxGeometry(.13, .08, .24), shoe); s.position.set(0, -.8, .04); L.add(s); }
    const body = new T.Mesh(new T.CylinderGeometry(.17, .23, .62, 16), sweater); body.position.y = 1.1; g.add(body);
    const hip = new T.Mesh(new T.CylinderGeometry(.21, .2, .14, 16), jeans); hip.position.y = .8; g.add(hip);
    parts.armL = limb(.06, .05, .58, sweater, -.25, 1.36); parts.armR = limb(.06, .05, .58, sweater, .25, 1.36);
    for (const A of [parts.armL, parts.armR]) { const h = new T.Mesh(new T.SphereGeometry(.055, 10, 8), skin); h.position.y = -.6; A.add(h); A.rotation.z = A === parts.armL ? -.08 : .08; }
    const neck = new T.Mesh(new T.CylinderGeometry(.05, .05, .12, 10), skin); neck.position.y = 1.45; g.add(neck);
    // big chibi head with a simple cartoon face
    const hg = new T.Group(); hg.position.y = 1.72; hg.scale.setScalar(1.5); g.add(hg); parts.head = hg;
    hg.add(new T.Mesh(new T.SphereGeometry(.15, 24, 18), skin));
    const eyeM = new T.MeshBasicMaterial({ color: 0x2a1408 });
    for (const s of [-1, 1]) { const e = new T.Mesh(new T.SphereGeometry(.019, 10, 8), eyeM); e.position.set(s * .052, .01, .142); e.scale.set(1, 1.3, .6); hg.add(e); }
    const blushM = new T.MeshBasicMaterial({ color: 0xe8848a, transparent: true, opacity: .55 });
    for (const s of [-1, 1]) { const c = new T.Mesh(new T.CircleGeometry(.022, 14), blushM); c.position.set(s * .085, -.035, .127); c.rotation.y = s * .55; hg.add(c); }
    const smile = new T.Mesh(new T.TorusGeometry(.03, .007, 6, 14, Math.PI), new T.MeshBasicMaterial({ color: 0xb01c30 }));
    smile.position.set(0, -.05, .143); smile.rotation.z = Math.PI; hg.add(smile);
    const cap = new T.Mesh(new T.SphereGeometry(.163, 24, 16, 0, Math.PI * 2, 0, Math.PI * .42), hair); cap.rotation.x = -.42; hg.add(cap);
    const back = new T.Mesh(new T.BoxGeometry(.3, .5, .09), hair); back.position.set(0, -.2, -.1); hg.add(back);
    const bot = new T.Mesh(new T.SphereGeometry(.15, 12, 8), hair); bot.scale.set(1, .5, .45); bot.position.set(0, -.45, -.1); hg.add(bot);
    for (const s of [-1, 1]) { const lk = new T.Mesh(new T.BoxGeometry(.06, .34, .07), hair); lk.position.set(s * .135, -.12, .02); lk.rotation.z = s * .08; hg.add(lk); }
    const shadow = new T.Mesh(new T.CircleGeometry(.3, 24), new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: .3, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = .01; g.add(shadow);
    g.scale.setScalar(.72);
    return g;
  }

  function build() {
    T = window.THREE;
    const cv = document.getElementById('mcv');
    renderer = new T.WebGLRenderer({ canvas: cv, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    scene = new T.Scene(); scene.background = new T.Color(0x1a0206); scene.fog = new T.Fog(0x1a0206, 14, 30);
    camera = new T.PerspectiveCamera(70, 1, .05, 60);
    pos = new T.Vector3(0, 0, L - 3.2);
    hero = makeHero(); scene.add(hero);

    glowTex = canvasTex(256, 256, (g, w, h) => {
      const r = g.createRadialGradient(w / 2, h * .35, 4, w / 2, h * .45, w * .55);
      r.addColorStop(0, 'rgba(255,214,160,.38)'); r.addColorStop(1, 'rgba(255,214,160,0)');
      g.fillStyle = r; g.fillRect(0, 0, w, h);
    });

    const wood = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#4a2a18'; g.fillRect(0, 0, w, h);
      const pw = w / 2, ph = h / 8;
      for (let y = 0; y < 8; y++) for (let x = -1; x < 3; x++) {
        const px = x * pw + (y % 2) * pw / 2;
        g.fillStyle = `hsl(${20 + Math.random() * 6},${38 + Math.random() * 10}%,${24 + Math.random() * 8}%)`;
        g.fillRect(px + 1, y * ph + 1, pw - 2, ph - 2);
      }
      for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .08})`; g.fillRect(Math.random() * w, Math.random() * h, 40 + Math.random() * 80, 1); }
    });
    wood.wrapS = wood.wrapT = T.RepeatWrapping; wood.repeat.set(4, 8);

    const wallTex = canvasTex(256, 512, (g, w, h) => {
      g.fillStyle = '#6d0c18'; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 32) { g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(x, 0, 16, h); }
      g.fillStyle = '#3f060e'; g.fillRect(0, h * .8, w, h * .2);       // wainscot
      g.fillStyle = '#c9965a'; g.fillRect(0, h * .8 - 4, w, 6);         // gold rail
      g.fillStyle = '#c9965a'; g.fillRect(0, 0, w, 5);
    });
    wallTex.wrapS = T.RepeatWrapping; wallTex.repeat.set(6, 1);

    const floor = new T.Mesh(new T.PlaneGeometry(W * 2, L * 2), new T.MeshLambertMaterial({ map: wood }));
    floor.rotation.x = -Math.PI / 2; scene.add(floor);
    const ceil = new T.Mesh(new T.PlaneGeometry(W * 2, L * 2), new T.MeshLambertMaterial({ color: 0x2a0409 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = H; scene.add(ceil);

    const wm = new T.MeshLambertMaterial({ map: wallTex });
    const endTex = wallTex.clone(); endTex.needsUpdate = true; endTex.repeat.set(3, 1);
    const em = new T.MeshLambertMaterial({ map: endTex });
    const walls = [[W * 2, 0, -L, 0, em], [W * 2, 0, L, Math.PI, em], [L * 2, -W, 0, Math.PI / 2, wm], [L * 2, W, 0, -Math.PI / 2, wm]];
    for (const [w, x, z, r, m] of walls) { const p = new T.Mesh(new T.PlaneGeometry(w, H), m); p.position.set(x, H / 2, z); p.rotation.y = r; scene.add(p); }

    // ceiling lamps
    for (let z = -8; z <= 8; z += 8) {
      const lamp = new T.Mesh(new T.CylinderGeometry(.5, .5, .06, 32), new T.MeshBasicMaterial({ color: 0xffe2b8 }));
      lamp.position.set(0, H - .03, z); scene.add(lamp);
      const pl = new T.PointLight(0xffd9a8, .9, 14, 1.6); pl.position.set(0, H - .4, z); scene.add(pl);
    }
    scene.add(new T.AmbientLight(0xffe6d0, .45));
    scene.add(new T.HemisphereLight(0xffd0b0, 0x2a0409, .35));

    // centrepiece: pedestal with gold 21
    const ped = new T.Mesh(new T.CylinderGeometry(.4, .48, 1, 40), new T.MeshLambertMaterial({ color: 0x8c1324 }));
    ped.position.set(0, .5, 0); scene.add(ped);
    const goldTex = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = 'rgba(0,0,0,0)'; g.fillRect(0, 0, w, h);
      g.font = '800 340px Manrope, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#b01c30'; g.fillText('21', w / 2 + 12, h / 2 + 12);
      const gr = g.createLinearGradient(0, 100, 0, 420); gr.addColorStop(0, '#fff0cc'); gr.addColorStop(1, '#c9965a');
      g.fillStyle = gr; g.fillText('21', w / 2, h / 2);
    });
    const num = new T.Mesh(new T.PlaneGeometry(1.3, 1.3), new T.MeshBasicMaterial({ map: goldTex, transparent: true, side: T.DoubleSide }));
    num.position.set(0, 1.65, 0); num.userData.spin = true; scene.add(num);
    window.__mnum = num;

    // end-wall title
    const title = canvasTex(1024, 256, (g, w, h) => {
      g.fillStyle = '#f2d3a2'; g.textAlign = 'center'; g.textBaseline = 'middle';
      let fs = 150; g.font = `${fs}px "Great Vibes", cursive`;
      while (g.measureText('Faridaxooon · 21').width > w - 40 && fs > 60) g.font = `${fs -= 6}px "Great Vibes", cursive`;
      g.fillText('Faridaxooon · 21', w / 2, h / 2);
    });
    const tm = new T.Mesh(new T.PlaneGeometry(4, 1), new T.MeshBasicMaterial({ map: title, transparent: true }));
    tm.position.set(0, 4.12, -L + .02); tm.scale.set(.8, .8, 1); scene.add(tm);
    const tm2 = new T.Mesh(new T.PlaneGeometry(4, 1), new T.MeshBasicMaterial({ map: canvasTex(1024, 256, (g, w, h) => {
      g.fillStyle = '#f2d3a2'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '120px "Great Vibes", cursive'; g.fillText('Xotiralar muzeyi', w / 2, h / 2);
    }), transparent: true }));
    tm2.position.set(0, 3.7, L - .02); tm2.rotation.y = Math.PI; scene.add(tm2);

    // frames: the last item hangs on the far wall, the rest from the entrance inward
    const P = window.PHOTOS, endP = P[P.length - 1], sides = P.slice(0, -1);
    const slots = [];
    for (const z of [7, 2, -3, -8]) slots.push([-W + .06, z, Math.PI / 2], [W - .06, z, -Math.PI / 2]);
    for (let j = 8; j < sides.length; j++) { const s = j % 2 ? 1 : -1; slots.push([s * (W - .06), 10.4 - Math.floor((j - 8) / 2) * 1.6, -s * Math.PI / 2]); }
    sides.forEach((p, j) => addFrame(j, p, ...slots[j]));
    if (endP) addFrame(sides.length, endP, 0, -L + .06, 0, true);

    addEventListener('resize', resize); resize();
    controls(cv);
  }

  function resize() {
    if (!renderer) return;
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 78 : 62; camera.updateProjectionMatrix();
  }

  function controls(cv) {
    addEventListener('keydown', e => { if (running) keys[e.key.toLowerCase()] = true; });
    addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
    // look + tap
    let look = null;
    cv.addEventListener('pointerdown', e => { look = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => {
      if (!look || e.pointerId !== look.id) return;
      yaw -= (e.clientX - look.x) * .005; pitch -= (e.clientY - look.y) * .004;
      pitch = Math.max(-.5, Math.min(.6, pitch)); look.x = e.clientX; look.y = e.clientY;
    });
    const end = e => {
      if (!look || e.pointerId !== look.id) return;
      if (Math.hypot(e.clientX - look.sx, e.clientY - look.sy) < 8 && performance.now() - look.t < 400) tap(e.clientX, e.clientY);
      look = null;
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', () => look = null);
    // joystick
    const base = document.getElementById('joy'), knob = base.firstElementChild; let jid = null;
    const setJ = e => {
      const r = base.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`; joy.x = dx / R; joy.y = dy / R;
    };
    base.addEventListener('pointerdown', e => { jid = e.pointerId; base.setPointerCapture(jid); setJ(e); e.stopPropagation(); });
    base.addEventListener('pointermove', e => { if (e.pointerId === jid) setJ(e); });
    const jend = e => { if (e.pointerId !== jid) return; jid = null; joy.x = joy.y = 0; knob.style.transform = ''; };
    base.addEventListener('pointerup', jend); base.addEventListener('pointercancel', jend);
  }

  const ray = () => new T.Raycaster();
  function tap(x, y) {
    const r = ray(); r.setFromCamera({ x: x / innerWidth * 2 - 1, y: -(y / innerHeight) * 2 + 1 }, camera);
    const hit = r.intersectObjects(frames)[0];
    if (hit && hit.distance < 12) openPhoto(hit.object.userData);
  }

  function openPhoto(d) {
    const box = document.getElementById('mview'), img = document.getElementById('mimg'), vid = document.getElementById('mvid');
    const map = d.photoMat.map;
    if (d.p.video) {
      img.hidden = true; vid.hidden = false; vid.src = d.p.video; vid.currentTime = 0;
      vid.play().catch(() => {});
    } else {
      vid.hidden = true; vid.pause(); img.hidden = false;
      img.src = d.p.src || (map.image.toDataURL ? map.image.toDataURL('image/jpeg', .9) : '');
    }
    box.hidden = false; document.getElementById('mclose').focus();
  }

  function step(t) {
    if (!running) return;
    const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
    let f = 0, s = 0;
    if (keys.w || keys.arrowup) f += 1; if (keys.s || keys.arrowdown) f -= 1;
    if (keys.a) s -= 1; if (keys.d) s += 1;
    if (keys.arrowleft) yaw += 1.8 * dt; if (keys.arrowright) yaw -= 1.8 * dt;
    f -= joy.y; s += joy.x;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    let mx = -sin * f + cos * s, mz = -cos * f - sin * s; const mag = Math.min(1, Math.hypot(mx, mz));
    if (mag > .05) {
      const n = Math.hypot(mx, mz); mx /= n; mz /= n;
      pos.x += mx * mag * 2.2 * dt; pos.z += mz * mag * 2.2 * dt;
      const want = Math.atan2(mx, mz); let d = want - face; d = Math.atan2(Math.sin(d), Math.cos(d)); face += d * Math.min(1, dt * 10);
      phase += dt * 9 * mag;
    } else phase *= .85;
    pos.x = Math.max(-W + .4, Math.min(W - .4, pos.x)); pos.z = Math.max(-L + .4, Math.min(L - .4, pos.z));
    const dc = Math.hypot(pos.x, pos.z); if (dc < .85) { pos.x *= .85 / dc; pos.z *= .85 / dc; }
    hero.position.set(pos.x, Math.abs(Math.sin(phase)) * .04, pos.z); hero.rotation.y = face;
    const sw = Math.sin(phase) * .6;
    parts.legL.rotation.x = sw; parts.legR.rotation.x = -sw; parts.armL.rotation.x = -sw * .8; parts.armR.rotation.x = sw * .8;
    // camera follows from behind
    const dist = 2.9, ch = 1.8 + pitch * 1.3;
    let cx = pos.x + sin * dist, cz = pos.z + cos * dist;
    cx = Math.max(-W + .25, Math.min(W - .25, cx)); cz = Math.max(-L + .25, Math.min(L - .25, cz));
    camera.position.set(cx, Math.max(.6, Math.min(H - .3, ch)), cz);
    camera.lookAt(pos.x - sin * .6, 1.0, pos.z - cos * .6);
    if (!reduce) window.__mnum.rotation.y += dt * .8;
    renderer.render(scene, camera);
    requestAnimationFrame(step);
  }

  function loadThree() {
    return new Promise((ok, no) => {
      if (window.THREE) return ok();
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
      s.onload = ok; s.onerror = no; document.head.appendChild(s);
    });
  }

  async function start() {
    const st = document.getElementById('mstatus');
    if (!started) {
      st.hidden = false; st.textContent = 'Muzey ochilmoqda…';
      try { await loadThree(); try { await document.fonts.load('120px "Great Vibes"'); } catch (e) {} build(); started = true; }
      catch (e) { st.textContent = "Muzeyni yuklab bo'lmadi. Internetni tekshirib, qayta urinib ko'ring."; return; }
      st.hidden = true;
    }
    yaw = 0; pitch = 0; face = Math.PI; phase = 0; pos.set(0, 0, L - 3.2);
    videos.forEach(v => v.play().catch(() => {}));
    running = true; last = performance.now(); resize(); requestAnimationFrame(step);
  }
  function stop() { videos.forEach(v => v.pause()); running = false; keys = {}; joy.x = joy.y = 0; }
  return { start, stop };
})();
