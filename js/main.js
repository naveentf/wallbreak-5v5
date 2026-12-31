// Start-up and the frame loop.
(async () => {
  const bar = v => $('loadB').style.width = v * 100 + '%'; try { Engine.init($('view')); } catch (e) { $('loadT').textContent = 'This browser cannot show 3D graphics'; $('loadT').style.fontSize = '32px'; return; }
  try { await Promise.all([makeTextures(v => bar(v * .8)), Models.load()]); } catch (e) { $('loadT').textContent = 'Could not load the game. Refresh the page to try again.'; $('loadT').style.fontSize = '32px'; return; } Models.init(); Phys.init(); Player.init(); Touch.init(); UI.init(); await new Promise(r => setTimeout(r)); UI.preview(); bar(1); UI.show('home'); $('load').classList.add('off');
  let last = performance.now(), drawn = last, orbit = 0; const STEP = 1 / 30;
  const sim = dt => { let n = 0; while (dt > 0 && n++ < 8) { const s = Math.min(dt, STEP); G.tick(s); dt -= s; } };
  const frame = now => {
    requestAnimationFrame(frame); const dt = Math.min(.25, (now - last) / 1000); last = now; drawn = performance.now(); if (dt <= 0) return; const p = UI.paused(), run = UI.inMatch && G.phase !== 'menu' && !p; if (run) { for (let r = dt, i = 0; r > 1e-6 && i < 6; i++) { const s = Math.min(r, .045); Player.update(s); r -= s; } sim(dt); if (G.phase !== 'menu') { drawActors(dt); UI.hud(dt); } }
    else if (!UI.inMatch) { orbit += dt * .07; const w = G.world, cx = w.W * C / 2, cz = w.H * C / 2, r = w.W * C * .6, c = Engine.cam; c.position.set(cx + Math.sin(orbit) * r, 11, cz + Math.cos(orbit) * r); c.up.set(0, 1, 0); c.lookAt(cx, 3.2, cz); const off = innerWidth > 760 ? 235 : 0; c.setViewOffset(innerWidth, innerHeight, -off, 0, innerWidth, innerHeight); c.fov = 52; c.updateProjectionMatrix(); for (const a of G.actors) if (a.view) a.view.g.visible = false; }
    if (UI.inMatch && Engine.cam.view) { Engine.cam.clearViewOffset(); } if (!p) Engine.update(dt, G.world); Engine.render(G.world, run && Player.showGun); Engine.adapt(dt);
  };
  requestAnimationFrame(frame);
  // Browsers stop or slow drawing for hidden tabs and covered windows (a covered window can still report itself visible). When that happens, a worker keeps the match running for everyone else.
  try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)']))); w.onmessage = () => { if ((document.hidden || performance.now() - drawn > 300) && Net.mode !== 'solo' && UI.inMatch) { const n = performance.now(), dt = Math.min(.25, (n - last) / 1000); last = n; sim(dt); } }; } catch { }
  window.ready = true;
})();
