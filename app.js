(function () {
  'use strict';

  var viewport = document.getElementById('viewport');
  var canvas = document.getElementById('stage');
  var fpsEl = document.getElementById('fps');
  var btnDark = document.getElementById('btnDark');
  var btnLight = document.getElementById('btnLight');
  var tapRing = document.getElementById('tapRing');
  var infMark = document.getElementById('inf');
  var fpBtn = document.getElementById('fpBtn');
  var sessionStatus = document.getElementById('sessionStatus');

  /* ---------- Self-Referential Source Code Texture ---------- */
  /* Render authentic JS + GLSL lines onto an 874x1727 offscreen canvas once,
     uploaded to WebGL2 as uCodeTex so code is 0% visible over the opaque orb
     and ONLY shows inside the eroded dark void + clean Bayer bottom panel. */
  var CODE_LINES = [
    '/* spectral-glitch :: noise tide eroding iridescent flow :: webgl2 es300 */',
    'var state = { dark: false, glitch: 0, surge: 0, ptrX: 0, ptrY: 0, settled: true };',
    'var fpBtn = document.getElementById(\'fpBtn\'), inf = document.getElementById(\'inf\');',
    '/* light traces it in 1.1s */ function traceInf(p) { fpBtn.style.setProperty(\'--scan\', p.toFixed(4)); }',
    'var trace = document.getElementById(\'infTrace\'), rings = { cx: 0.256, cy: 0.570, R: 0.470, spacing: 0.0236 };',
    'var tide = { pitch: 12.5, bayerCell: 3.0, surgeSpan: 0.24, settleSec: 1.05, bars: [16, 7, 3.5] };',
    '/* the cursor keeps blinking */ function go() { if (document.body.dataset.leaving) return; triggerSwitch(); }',
    '/* follow the finger a little */ var swipe = { active: false, y0: 0 };',
    'function swStart(e) { if (e.pointerType !== \'touch\') return; swipe.active = true; swipe.y0 = e.clientY; }',
    'function swMove(e) { if (!swipe.active || leaving || blocked(e)) return; var dy = Math.max(0, swipe.y0 - e.clientY);',
    '  entry.style.transition = \'none\'; entry.style.transform = \'translateY(\' + (-dy * 0.35).toFixed(1) + \'px)\';',
    '  entry.style.opacity = String(Math.max(0.35, 1 - dy / 260)); }',
    'function swEnd() { if (!swipe.active) return; swipe.active = false;',
    '  entry.style.transition = \'transform .45s cubic-bezier(.16,1,.3,1), opacity .35s ease\'; entry.style.transform = \'\'; }',
    'document.addEventListener(\'pointermove\', onPointerMove, { passive: true });',
    'document.addEventListener(\'pointerup\', swEnd); document.addEventListener(\'pointercancel\', swEnd);',
    '/* ---------- WebGL2 Spectral Glitch & Noise Tide Pipeline ---------- */',
    'var canvas = document.getElementById(\'stage\'), fpsEl = document.getElementById(\'fps\');',
    'var gl = canvas.getContext(\'webgl2\', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: \'high-performance\' });',
    'if (!gl) { document.body.classList.add(\'no-gl\'); return; }',
    'var FS_VERT = [ \'#version 300 es\', \'in vec2 aPos; out vec2 vUv;\',',
    '  \'void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }\' ].join(\'\\n\');',
    '/* Lattice values come from an integer hash. The float hash is chaotic, and a GPU that rounds (i+1)*k',
    'differently on each side of a cell edge tears the smoke into blocks; integers agree bit for bit, so the cells meet. Needs highp int. */',
    'var NOISE = [ \'uint pcgh(uint v){ uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }\' ].join(\'\\n\');'
  ];

  function buildCodeCanvas() {
    var c = document.createElement('canvas');
    c.width = 874;
    c.height = 1727;
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#ffffff';
    // Match native reference density (~68-69 monospace chars spanning the full 874px width edge-to-edge)
    ctx.font = '300 21.4px "JetBrains Mono", "Consolas", "SFMono-Regular", monospace';
    ctx.textBaseline = 'top';

    var lineHeight = 30;
    var padX = 4;
    var maxPxW = c.width - padX * 2;
    var wrapped = [];

    // Wrap strictly by measured pixel width so every full line reaches cleanly to the right edge
    for (var i = 0; i < CODE_LINES.length; i++) {
      var line = CODE_LINES[i];
      if (!line.length) {
        wrapped.push('');
        continue;
      }
      var pos = 0;
      while (pos < line.length) {
        var end = line.length;
        while (end > pos + 1 && ctx.measureText(line.slice(pos, end)).width > maxPxW) {
          end--;
        }
        wrapped.push(line.slice(pos, end));
        pos = end;
      }
    }

    // Ensure every wrapped line fills across the full canvas width (no empty right-hand margin on short tail lines)
    var padPool = CODE_LINES.join('  ');
    var padCursor = 0;
    for (var w = 0; w < wrapped.length; w++) {
      var cur = wrapped[w];
      if (ctx.measureText(cur).width < maxPxW * 0.86) {
        var extra = '  ' + padPool.slice(padCursor) + '  ' + padPool;
        var cut = 0;
        while (cut < extra.length && ctx.measureText(cur + extra.slice(0, cut + 1)).width <= maxPxW) {
          cut++;
        }
        wrapped[w] = cur + extra.slice(0, cut);
        padCursor = (padCursor + cut + 19) % padPool.length;
      }
    }

    // Align bottom of wrapped block cleanly near bottom of 1727px viewport
    var totalH = wrapped.length * lineHeight;
    var startY = Math.max(8, 1716 - totalH);

    var y = startY;
    for (var j = 0; j < wrapped.length; j++) {
      ctx.fillText(wrapped[j], padX, y);
      y += lineHeight;
    }
    var fillY = startY - lineHeight;
    var k = wrapped.length - 1;
    while (fillY > -lineHeight) {
      ctx.fillText(wrapped[k], padX, fillY);
      fillY -= lineHeight;
      k = (k - 1 + wrapped.length) % wrapped.length;
    }
    return c;
  }

  /* ---------- Theme & Transition State ---------- */
  var isDark = false;
  var darkCurrent = 0.0;
  var glitchEnv = 0.0;
  var surgeEnv = 0.0;
  var flipTimer = null;

  var ptrTargetX = 0.0;
  var ptrTargetY = 0.0;
  var ptrX = 0.0;
  var ptrY = 0.0;

  function applyDomTheme(dark) {
    document.body.dataset.theme = dark ? 'dark' : 'light';
    btnDark.classList.toggle('is-active', dark);
    btnDark.setAttribute('aria-pressed', String(dark));
    btnLight.classList.toggle('is-active', !dark);
    btnLight.setAttribute('aria-pressed', String(!dark));
  }

  function showTapRingOn(btn) {
    var navRect = btn.parentElement.getBoundingClientRect();
    var btnRect = btn.getBoundingClientRect();
    tapRing.style.left = (btnRect.left - navRect.left + btnRect.width * 0.5).toFixed(1) + 'px';
    tapRing.style.top = (btnRect.top - navRect.top + btnRect.height * 0.5).toFixed(1) + 'px';
    tapRing.classList.remove('is-pulsing');
    void tapRing.offsetWidth;
    tapRing.classList.add('is-pulsing');
  }

  function switchTheme(nextDark, triggerBtn) {
    if (triggerBtn) showTapRingOn(triggerBtn);
    if (nextDark === isDark) {
      glitchEnv = Math.max(glitchEnv, 0.25);
      surgeEnv = Math.max(surgeEnv, 0.42);
      return;
    }

    isDark = nextDark;
    glitchEnv = 0.85;
    surgeEnv = 1.0;

    if (flipTimer) clearTimeout(flipTimer);
    // Flip polarity swiftly behind the initial tear burst (~110ms) so the surge lands in the new theme
    flipTimer = setTimeout(function () {
      darkCurrent = isDark ? 1.0 : 0.0;
      applyDomTheme(isDark);
    }, 110);
  }

  btnDark.addEventListener('click', function () {
    switchTheme(true, btnDark);
  });

  btnLight.addEventListener('click', function () {
    switchTheme(false, btnLight);
  });

  window.__spectral = {
    setTheme: function (mode, instant) {
      var nextDark = mode === 'dark';
      if (instant) {
        if (flipTimer) clearTimeout(flipTimer);
        isDark = nextDark;
        darkCurrent = isDark ? 1.0 : 0.0;
        glitchEnv = 0.0;
        surgeEnv = 0.0;
        applyDomTheme(isDark);
      } else {
        switchTheme(nextDark, nextDark ? btnDark : btnLight);
      }
    },
    setTransitionSample: function (darkVal, glitchVal, surgeVal) {
      if (flipTimer) clearTimeout(flipTimer);
      isDark = darkVal >= 0.5;
      darkCurrent = darkVal;
      glitchEnv = glitchVal;
      surgeEnv = surgeVal;
      applyDomTheme(isDark);
    }
  };

  /* ---------- Fingerprint Press + Infinity Trace ---------- */
  function triggerInfTrace() {
    infMark.classList.remove('is-tracing');
    void infMark.offsetWidth;
    infMark.classList.add('is-tracing');
  }

  fpBtn.addEventListener('pointerdown', function () {
    fpBtn.classList.add('is-holding');
    sessionStatus.textContent = 'SESSION SYNC';
    triggerInfTrace();
  });

  function releaseFp(triggerToggle) {
    if (!fpBtn.classList.contains('is-holding')) return;
    fpBtn.classList.remove('is-holding');
    sessionStatus.textContent = 'SESSION HELD';
    if (triggerToggle) {
      switchTheme(!isDark, !isDark ? btnDark : btnLight);
    }
  }

  fpBtn.addEventListener('pointerup', function () {
    releaseFp(true);
  });
  fpBtn.addEventListener('pointerleave', function () {
    releaseFp(false);
  });
  fpBtn.addEventListener('pointercancel', function () {
    releaseFp(false);
  });

  /* ---------- Pointer Parallax & Keyboard Shortcuts ---------- */
  document.addEventListener(
    'pointermove',
    function (e) {
      var rect = viewport.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var nx = ((e.clientX - rect.left) / rect.width) * 2.0 - 1.0;
      var ny = ((e.clientY - rect.top) / rect.height) * 2.0 - 1.0;
      ptrTargetX = Math.max(-1, Math.min(1, nx));
      ptrTargetY = Math.max(-1, Math.min(1, ny));
    },
    { passive: true }
  );

  document.addEventListener('pointercancel', function () {
    ptrTargetX = 0.0;
    ptrTargetY = 0.0;
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'd' || e.key === 'D') switchTheme(true, btnDark);
    if (e.key === 'l' || e.key === 'L') switchTheme(false, btnLight);
    if (e.key === ' ') {
      e.preventDefault();
      switchTheme(!isDark, !isDark ? btnDark : btnLight);
    }
  });

  /* ---------- WebGL2 Pipeline ---------- */
  var gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance'
  });

  if (!gl) {
    document.body.classList.add('no-gl');
    return;
  }

  function compileShader(type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('Shader compile error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  var vs = compileShader(gl.VERTEX_SHADER, FS_VERT);
  var fs = compileShader(gl.FRAGMENT_SHADER, FS_FRAG);
  if (!vs || !fs) {
    document.body.classList.add('no-gl');
    return;
  }

  var prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error('Program link error:', gl.getProgramInfoLog(prog));
    document.body.classList.add('no-gl');
    return;
  }

  var vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  var vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  var aPosLoc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(aPosLoc);
  gl.vertexAttribPointer(aPosLoc, 2, gl.FLOAT, false, 0, 0);

  // Upload self-referential code canvas as texture unit 0
  var codeCanvas = buildCodeCanvas();
  var codeTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, codeTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, codeCanvas);

  var uRes = gl.getUniformLocation(prog, 'uRes');
  var uTime = gl.getUniformLocation(prog, 'uTime');
  var uDark = gl.getUniformLocation(prog, 'uDark');
  var uGlitch = gl.getUniformLocation(prog, 'uGlitch');
  var uSurge = gl.getUniformLocation(prog, 'uSurge');
  var uPointer = gl.getUniformLocation(prog, 'uPointer');
  var uCodeTex = gl.getUniformLocation(prog, 'uCodeTex');

  function resize() {
    var rect = viewport.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(rect.width * dpr));
    var h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }

  resize();
  window.addEventListener('resize', resize);

  /* ---------- Render & Live FPS Loop ---------- */
  var startTs = performance.now();
  var prevTs = startTs;
  var fpsAccum = 0;
  var fpsFrames = 0;
  var lastFpsUpdate = startTs;

  function render(now) {
    var dt = Math.min(0.05, (now - prevTs) * 0.001);
    prevTs = now;

    var kPtr = 1.0 - Math.exp(-dt * 6.5);
    ptrX += (ptrTargetX - ptrX) * kPtr;
    ptrY += (ptrTargetY - ptrY) * kPtr;

    if (glitchEnv > 0.001) {
      glitchEnv *= Math.exp(-dt * 9.0);
    } else {
      glitchEnv = 0.0;
    }

    if (surgeEnv > 0.001) {
      surgeEnv *= Math.exp(-dt * 2.55);
    } else {
      surgeEnv = 0.0;
    }

    fpsFrames++;
    fpsAccum += dt;
    if (now - lastFpsUpdate >= 350 && fpsAccum > 0) {
      var measured = Math.round(fpsFrames / fpsAccum);
      fpsEl.textContent = String(Math.max(1, Math.min(120, measured)));
      fpsFrames = 0;
      fpsAccum = 0;
      lastFpsUpdate = now;
    }

    var elapsed = (now - startTs) * 0.001;

    gl.useProgram(prog);
    gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, codeTex);
    gl.uniform1i(uCodeTex, 0);
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, elapsed);
    gl.uniform1f(uDark, darkCurrent);
    gl.uniform1f(uGlitch, glitchEnv);
    gl.uniform1f(uSurge, surgeEnv);
    gl.uniform2f(uPointer, ptrX, ptrY);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();
