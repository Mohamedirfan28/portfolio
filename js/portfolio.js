(function () {
  'use strict';

  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const body = document.body;
  const introStage = document.getElementById('intro-stage');
  const introOrb = document.getElementById('intro-orb');
  const introBar = document.getElementById('intro-bar');
  const introWordWrap = document.getElementById('intro-word-wrap');
  const introSkip = document.getElementById('intro-skip');
  const siteNav = document.getElementById('site-nav');
  const heroWordmark = document.getElementById('hero-wordmark');
  const heroMeta = document.getElementById('hero-meta');
  const replayIntroBtn = document.getElementById('replay-intro-btn');

  function isLightMode() {
    return document.documentElement.getAttribute('data-theme') === 'light';
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function easeOutExpo(t) {
    return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
  }

  // Halftone portrait
  const Portrait = (function () {
    const portraitCanvas = document.getElementById('portrait-canvas');
    if (!portraitCanvas || !window.PORTRAIT_DATA) {
      return { init: () => {}, startSwarm: () => {}, showInstant: () => {}, reset: () => {} };
    }

    const ctx = portraitCanvas.getContext('2d');
    const { cols, rows, d: flat } = window.PORTRAIT_DATA;
    let width = 0;
    let height = 0;
    let particles = [];
    let swarmStarted = false;
    let swarmStartTime = 0;
    const mouse = { x: -9999, y: -9999, active: false };
    let heroVisible = true;

    function buildParticles() {
      const heroRect = portraitCanvas.parentElement.getBoundingClientRect();
      width = Math.max(320, heroRect.width);
      height = Math.max(480, heroRect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      portraitCanvas.width = Math.round(width * dpr);
      portraitCanvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Keep the face above the wordmark as the viewport changes.
      const aspect = cols / rows;
      const targetH = Math.min(height * 0.92, width * 1.18);
      const targetW = targetH * aspect;
      const offsetX = (width - targetW) * 0.5;
      const offsetY = Math.max(46, height * 0.065);

      const cellX = targetW / cols;
      const cellY = targetH / rows;
      const maxR = Math.min(cellX, cellY) * 0.53;

      // Each point contains its column, row and brightness.
      const stride = 3;
      const preserveSettled = particles.length === flat.length / stride && swarmStarted;
      const next = [];

      for (let i = 0; i < flat.length; i += stride) {
        const col = flat[i];
        const row = flat[i + 1];
        const bv = flat[i + 2] / 255;

        const tx = offsetX + (col + 0.5) * cellX;
        const ty = offsetY + (row + 0.5) * cellY;
        const r = Math.max(0.65, maxR * Math.pow(bv, 0.58));
        const shade = Math.round(92 + 163 * Math.pow(bv, 0.55));

        // Scatter the initial positions around the center.
        const angle = Math.random() * Math.PI * 2;
        const spreadX = (Math.random() - 0.5) * width * 0.68;
        const spreadY = (Math.random() - 0.5) * height * 0.92;
        const sx = width * 0.5 + spreadX * (0.35 + Math.random() * 0.65);
        const sy = height * 0.46 + spreadY * (0.45 + Math.random() * 0.6);

        // Points near the face settle first.
        const distFromCenter = Math.hypot((col - cols * 0.5) / cols, (row - rows * 0.42) / rows);
        const delay = Math.min(1.65, distFromCenter * 1.15 + Math.random() * 0.85);

        next.push({
          tx, ty,
          x: preserveSettled ? tx : sx,
          y: preserveSettled ? ty : sy,
          vx: 0, vy: 0,
          sx, sy,
          r,
          shade,
          alphaBase: Math.min(1, 0.58 + bv * 0.42),
          delay,
          dur: 1.15 + Math.random() * 0.95,
          phase: Math.random() * Math.PI * 2,
          angle
        });
      }

      particles = next;
    }

    function render(now) {
      requestAnimationFrame(render);
      if (!heroVisible) return;

      ctx.clearRect(0, 0, width, height);
      if (!swarmStarted) return;

      const elapsed = (now - swarmStartTime) * 0.001;
      const mouseRadius = Math.min(130, width * 0.12);
      const mouseR2 = mouseRadius * mouseRadius;
      const light = isLightMode();

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const gray = light ? Math.max(8, 255 - p.shade) : p.shade;
        const blue = light ? Math.max(10, gray) : gray;

        if (elapsed < p.delay) {
          // Subtle dust drifting before pulling in
          if (elapsed > p.delay - 0.85) {
            const fade = Math.max(0, (elapsed - (p.delay - 0.85)) / 0.85) * 0.45;
            const driftX = p.sx + Math.sin(elapsed * 1.6 + p.phase) * 14;
            const driftY = p.sy + Math.cos(elapsed * 1.4 + p.phase) * 14;
            ctx.fillStyle = `rgba(${gray},${gray},${blue},${fade.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(driftX, driftY, Math.max(0.7, p.r * 0.55), 0, Math.PI * 2);
            ctx.fill();
          }
          continue;
        }

        const t = Math.min(1, (elapsed - p.delay) / p.dur);
        const eased = easeOutExpo(t);

        // Swirl during the approach, then use spring motion.
        if (t < 1) {
          const swirl = (1 - eased) * 28;
          p.x = p.sx + (p.tx - p.sx) * eased + Math.sin(p.angle + eased * 4.2) * swirl;
          p.y = p.sy + (p.ty - p.sy) * eased + Math.cos(p.angle + eased * 4.2) * swirl * 0.6;
        } else {
          if (mouse.active) {
            const dx = p.x - mouse.x;
            const dy = p.y - mouse.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < mouseR2 && d2 > 0.01) {
              const dist = Math.sqrt(d2);
              const force = (1 - dist / mouseRadius) * 2.8;
              p.vx += (dx / dist) * force;
              p.vy += (dy / dist) * force;
            }
          }
          p.vx += (p.tx - p.x) * 0.095;
          p.vy += (p.ty - p.y) * 0.095;
          p.vx *= 0.80;
          p.vy *= 0.80;
          p.x += p.vx;
          p.y += p.vy;
        }

        // Subtle organic shimmer on settled portrait
        const shimmer = t >= 1 ? 0.92 + 0.08 * Math.sin(elapsed * 1.4 + p.phase) : 0.65 + 0.35 * eased;
        const alpha = p.alphaBase * Math.min(1, eased * 1.25) * shimmer;
        const rad = t >= 1 ? p.r : Math.max(0.75, p.r * (0.45 + 0.55 * eased));

        ctx.fillStyle = `rgba(${gray},${gray},${blue},${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function onMouseMove(e) {
      const rect = portraitCanvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      mouse.active = x >= 0 && x <= rect.width && y >= 0 && y <= rect.height;
      mouse.x = x;
      mouse.y = y;
    }

    function onMouseLeave() {
      mouse.active = false;
    }

    function init() {
      buildParticles();
      let resizeTimer;
      window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(buildParticles, 120);
      }, { passive: true });
      window.addEventListener('mousemove', onMouseMove, { passive: true });
      window.addEventListener('mouseleave', onMouseLeave, { passive: true });

      if ('IntersectionObserver' in window) {
        const obs = new IntersectionObserver(
          (entries) => { heroVisible = entries[0].isIntersecting; },
          { threshold: 0.02 }
        );
        obs.observe(portraitCanvas.parentElement);
      }

      requestAnimationFrame(render);
    }

    function startSwarm() {
      buildParticles();
      swarmStarted = true;
      swarmStartTime = performance.now();
    }

    function showInstant() {
      buildParticles();
      swarmStarted = true;
      swarmStartTime = performance.now() - 6000;
      particles.forEach((p) => {
        p.x = p.tx;
        p.y = p.ty;
      });
    }

    function reset() {
      swarmStarted = false;
      ctx.clearRect(0, 0, width, height);
    }

    return { init, startSwarm, showInstant, reset };
  })();

  // Intro timeline. Skip and replay both cancel pending steps.
  const SOURCE_WORD = 'MOHAMED IRFAN';
  const TARGET_WORD = 'PORTFOLIO';
  let introFrame;
  const introTimers = [];

  function schedule(fn, ms) {
    introTimers.push(setTimeout(fn, ms));
  }

  function clearIntroTimers() {
    cancelAnimationFrame(introFrame);
    introTimers.forEach(clearTimeout);
    introTimers.length = 0;
  }

  function buildIntroLetters() {
    introWordWrap.innerHTML = '';
    const chars = [];
    for (let i = 0; i < SOURCE_WORD.length; i++) {
      const span = document.createElement('span');
      const ch = SOURCE_WORD[i];
      span.className = 'intro-char' + (ch === ' ' ? ' is-space' : '');
      span.textContent = ch === ' ' ? '\u00A0' : ch;
      introWordWrap.appendChild(span);
      chars.push(span);
    }
    return chars;
  }

  function setHeroVisible(visible) {
    siteNav.classList.toggle('revealed', visible);
    heroWordmark.classList.toggle('revealed', visible);
    heroMeta.classList.toggle('revealed', visible);
    introStage.classList.toggle('done', visible);
    introSkip.classList.toggle('hidden', visible);
    body.classList.toggle('intro-lock', !visible);
  }

  function finishIntro(animatePortrait) {
    clearIntroTimers();
    introWordWrap.style.transition = animatePortrait ? 'opacity 0.45s ease' : 'none';
    introWordWrap.style.opacity = '0';
    setHeroVisible(true);
    if (animatePortrait) Portrait.startSwarm();
    else Portrait.showInstant();
  }

  function resetIntro() {
    clearIntroTimers();
    window.scrollTo({ top: 0, behavior: 'auto' });
    setHeroVisible(false);
    Portrait.reset();

    introOrb.style.opacity = '0';
    introBar.style.opacity = '0';

    introWordWrap.style.transition = 'none';
    introWordWrap.style.opacity = '1';
    introWordWrap.style.transform = 'translate(-50%, -50%) scale(1)';

    return buildIntroLetters();
  }

  // One clock keeps both waves attached to the rotating bar, even on slow frames.
  function animateName(chars) {
    const gap = SOURCE_WORD.indexOf(' ');
    const flights = chars.flatMap((letter, i) => {
      if (i === gap) return [];
      const side = i < gap ? -1 : 1;
      const order = Math.abs(i - gap) - 1;
      return [{
        letter, side, order,
        start: side < 0 ? 2010 + order * 112 : 3080 + order * 116,
        duration: 330 + order * 27
      }];
    });

    function progress(ms, start, duration) {
      return Math.max(0, Math.min(1, (ms - start) / duration));
    }

    function smooth(t) {
      return t * t * (3 - 2 * t);
    }

    function swing(ms) {
      const left = smooth(progress(ms, 1670, 450));
      const right = smooth(progress(ms, 2510, 760));
      const back = smooth(progress(ms, 3620, 340));
      return 62 * (-left + 2 * right - back);
    }

    let nameWidth, size, pivotX;
    function measure() {
      nameWidth = introWordWrap.offsetWidth;
      size = parseFloat(getComputedStyle(introWordWrap).fontSize);
      const center = (letter) => letter.offsetLeft + letter.offsetWidth / 2 - nameWidth / 2;
      pivotX = center(chars[gap]);
      for (const flight of flights) flight.targetX = center(flight.letter);
    }

    const started = performance.now();
    function frame(now) {
      const ms = now - started;
      if (nameWidth !== introWordWrap.offsetWidth) measure();
      // Start the pendulum in the center. Let the longer first name move
      // the pivot into the space between the words as the bar swings right.
      const shift = pivotX * (smooth(progress(ms, 2310, 770)) - 1);
      introWordWrap.style.transform = `translate(-50%, -50%) translateX(${shift}px)`;
      const pivotY = size * 0.69;
      const drop = progress(ms, 0, 710);
      const bounce = progress(ms, 710, 500);
      const orbY = pivotY - (1 - drop * drop) * (introStage.clientHeight * 0.55 + pivotY)
        - size * 0.32 * 4 * bounce * (1 - bounce);
      const fade = smooth(progress(ms, 3620, 340));
      introOrb.style.transform = `translate(-50%, -50%) translate(${pivotX + shift}px, ${orbY}px) scale(${1 - fade})`;
      introOrb.style.opacity = 1 - fade;

      const fall = progress(ms, 1240, 420);
      const barY = pivotY - size * 2.7 * (1 - fall * fall);
      introBar.style.opacity = progress(ms, 1240, 120) * (1 - fade);
      introBar.style.transform = `translate(-50%, -100%) translate(${pivotX + shift}px, ${barY}px) rotate(${swing(ms)}deg) scale(${1 - fade}) translateY(-0.26em)`;

      for (const { letter, side, order, start, duration, targetX } of flights) {
        if (ms < start) continue;
        const t = progress(ms, start, duration);
        if (t === 1) {
          letter.style.opacity = '1';
          letter.style.transform = 'none';
          continue;
        }

        // Unfold along the bar, release, then arc into the measured letter slot.
        const angle = swing(Math.min(ms, start + 70));
        const radians = angle * Math.PI / 180;
        const radius = size * 0.65;
        const originX = pivotX + Math.sin(radians) * radius;
        const originY = pivotY - Math.cos(radians) * radius;
        const arc = 4 * t * (1 - t);
        const x = (originX - targetX) * (1 - smooth(t)) + side * size * 0.06 * arc;
        const y = originY * (1 - t) - size * (0.82 + order * 0.065) * arc;
        const spin = (angle - side * 180) * (1 - smooth(t));
        const unfold = smooth(Math.min(1, t * 4));
        const scale = 0.73 + 0.27 * smooth(t);
        letter.style.opacity = Math.min(1, t * 12);
        letter.style.transform = `translate(${x}px, ${y}px) rotate(${spin}deg) scale(${scale * (0.2 + 0.8 * unfold)}, ${scale})`;
      }

      if (ms < 4050) {
        introFrame = requestAnimationFrame(frame);
      } else {
        schedule(() => flipWordmark(chars), 330);
        schedule(() => alignWordmark(chars), 1930);
      }
    }
    introFrame = requestAnimationFrame(frame);
  }

  function flipWordmark(chars) {
    // Collapse the trailing letters before flipping the remaining slots.
    for (let k = TARGET_WORD.length; k < chars.length; k++) {
      const extra = chars[k];
      schedule(() => {
        extra.style.transition = 'transform 0.26s ease, opacity 0.22s ease, width 0.34s cubic-bezier(0.16, 1, 0.3, 1)';
        extra.style.transform = 'rotateX(88deg) scaleY(0.15)';
        extra.style.opacity = '0';
        extra.style.width = '0px';
        extra.textContent = '';
      }, (k - TARGET_WORD.length) * 55);
    }

    for (let i = 0; i < TARGET_WORD.length; i++) {
      schedule(() => {
        const letter = chars[i];
        if (!letter) return;
        const targetChar = TARGET_WORD[i];

        letter.style.transition = 'transform 0.22s cubic-bezier(0.55, 0.055, 0.675, 0.19), opacity 0.22s ease';
        letter.style.transform = 'rotateX(88deg) scaleY(0.2)';
        letter.style.opacity = '0.35';

        schedule(() => {
          letter.classList.remove('is-space');
          letter.textContent = targetChar;
          letter.style.transform = 'rotateX(-88deg) scaleY(0.2)';
          requestAnimationFrame(() => {
            letter.style.transition = 'transform 0.38s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.28s ease';
            letter.style.transform = 'rotateX(0deg) scaleY(1)';
            letter.style.opacity = '1';
          });
        }, 220);
      }, i * 95);
    }
  }

  function alignWordmark(chars) {
    const targetRect = heroWordmark.getBoundingClientRect();
    const wrapRect = introWordWrap.getBoundingClientRect();
    const dy = targetRect.top + targetRect.height * 0.5 - (wrapRect.top + wrapRect.height * 0.5);
    // Match font sizes because the hero wordmark fills its container.
    const heroFs = parseFloat(getComputedStyle(heroWordmark).fontSize);
    const introFs = chars[0] ? parseFloat(getComputedStyle(chars[0]).fontSize) : heroFs;
    const scale = introFs > 0 ? heroFs / introFs : 1;

    introWordWrap.style.transition = 'transform 1.05s cubic-bezier(0.16, 1, 0.3, 1)';
    introWordWrap.style.transform = `translate(-50%, calc(-50% + ${dy}px)) scale(${scale.toFixed(3)})`;

    schedule(() => finishIntro(true), 980);
  }

  function playIntro() {
    if (prefersReduced) {
      finishIntro(false);
      return;
    }

    animateName(resetIntro());
  }

  // Navigation and scroll effects
  function initNav() {
    const navToggle = document.getElementById('nav-toggle');
    const mobileDrawer = document.getElementById('mobile-drawer');
    const navAnchors = Array.from(document.querySelectorAll('.nav-links a'));
    const sections = navAnchors.map((link) => document.getElementById(link.dataset.nav)).filter(Boolean);

    function onScroll() {
      const y = window.scrollY;
      siteNav.classList.toggle('scrolled', y > 40);

      const probe = y + window.innerHeight * 0.32;
      let current = 'home';
      sections.forEach((section) => {
        const top = section.getBoundingClientRect().top + y;
        if (probe >= top) current = section.id;
      });
      navAnchors.forEach((a) => {
        a.classList.toggle('active', a.dataset.nav === current);
      });
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // Mobile drawer
    if (navToggle && mobileDrawer) {
      function setDrawer(open) {
        navToggle.classList.toggle('open', open);
        navToggle.setAttribute('aria-expanded', String(open));
        mobileDrawer.classList.toggle('open', open);
        mobileDrawer.setAttribute('aria-hidden', String(!open));
        body.style.overflow = open ? 'hidden' : '';
      }

      navToggle.addEventListener('click', () => {
        setDrawer(!mobileDrawer.classList.contains('open'));
      });

      mobileDrawer.querySelectorAll('[data-drawer-link]').forEach((link) => {
        link.addEventListener('click', () => setDrawer(false));
      });
    }
  }

  function initScrollReveals() {
    const items = document.querySelectorAll('.reveal');
    if (prefersReduced || !('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('in-view'));
      return;
    }

    const obs = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in-view');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14, rootMargin: '0px 0px -40px 0px' }
    );
    items.forEach((el) => obs.observe(el));
  }

  function initCounters() {
    const counters = document.querySelectorAll('[data-count]');
    if (!counters.length || prefersReduced || !('IntersectionObserver' in window)) return;

    const obs = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          const target = Number(el.dataset.count);
          const suffix = el.dataset.suffix || '';
          const start = performance.now();
          const dur = 1250;

          function tick(now) {
            const t = Math.min(1, (now - start) / dur);
            const val = Math.round(target * easeOutCubic(t));
            el.textContent = val + suffix;
            if (t < 1) requestAnimationFrame(tick);
          }
          requestAnimationFrame(tick);
          observer.unobserve(el);
        });
      },
      { threshold: 0.5 }
    );
    counters.forEach((el) => obs.observe(el));
  }

  // Contact and cursor interactions
  function initCopyEmail() {
    const copyEmailBtn = document.getElementById('copy-email-btn');
    const toast = document.getElementById('toast');
    if (!copyEmailBtn) return;
    let toastTimer;

    function showToast(msg) {
      toast.textContent = msg;
      toast.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
    }

    copyEmailBtn.addEventListener('click', () => {
      const email = document.querySelector('.contact-email-link').textContent.trim();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(email).then(
          () => showToast('Email copied to clipboard'),
          () => showToast(email)
        );
      } else {
        const tmp = document.createElement('input');
        tmp.value = email;
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand('copy');
        document.body.removeChild(tmp);
        showToast('Email copied to clipboard');
      }
    });
  }

  function initCursor() {
    const cursorRing = document.getElementById('cursor-ring');
    if (!cursorRing || window.matchMedia('(hover: none)').matches) return;
    let cx = -100, cy = -100, tx = -100, ty = -100;

    window.addEventListener('mousemove', (e) => {
      tx = e.clientX;
      ty = e.clientY;
      cursorRing.classList.add('visible');
    }, { passive: true });

    window.addEventListener('mouseleave', () => {
      cursorRing.classList.remove('visible');
    });

    document.addEventListener('mouseover', (e) => {
      const interactive = e.target.closest('a, button, .pill, .project-card');
      cursorRing.classList.toggle('hovered', Boolean(interactive));
    });

    function loop() {
      cx += (tx - cx) * 0.22;
      cy += (ty - cy) * 0.22;
      cursorRing.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%)`;
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  // Follow changes to the system theme unless a saved preference exists.
  function initTheme() {
    if (!window.matchMedia) return;
    const preference = window.matchMedia('(prefers-color-scheme: light)');
    preference.addEventListener('change', (event) => {
      try {
        if (localStorage.getItem('portfolio-theme')) return;
      } catch {
        // Storage may be disabled.
      }
      if (event.matches) document.documentElement.dataset.theme = 'light';
      else document.documentElement.removeAttribute('data-theme');
    });
  }

  // Initialize after the markup and portrait data have loaded.
  initTheme();
  Portrait.init();
  initNav();
  initScrollReveals();
  initCounters();
  initCopyEmail();
  initCursor();

  if (introSkip) {
    introSkip.addEventListener('click', () => {
      if (body.classList.contains('intro-lock')) finishIntro(false);
    });
  }

  if (replayIntroBtn) {
    replayIntroBtn.addEventListener('click', playIntro);
  }

  playIntro();
})();
