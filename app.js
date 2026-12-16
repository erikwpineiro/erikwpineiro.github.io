/* ============================================================
   app.js — v2 "Dynamic" renderer
   1) Reads content.json and builds the page (all content stays here).
   2) Animates: particle canvas, typing effect, GSAP scroll reveals,
      scroll-drawn career timeline.
   Falls back gracefully: no GSAP or reduced-motion => fully
   readable, static page.
   ============================================================ */

(async function () {
  "use strict";

  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let c;
  try {
    const res = await fetch("content.json", { cache: "no-store" });
    c = await res.json();
  } catch (err) {
    console.error("Failed to load content.json", err);
    return;
  }

  /* ---------- helpers ---------- */

  const ESCAPE = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (m) => ESCAPE[m]);
  const $ = (sel, root = document) => root.querySelector(sel);
  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    return n;
  };

  /* ---------- meta ---------- */

  document.title = c.meta.title;
  const md = document.querySelector('meta[name="description"]');
  if (md) md.setAttribute("content", c.meta.description);

  /* ---------- nav ---------- */

  $(".nav-name").textContent = c.identity.nameFirst + " " + c.identity.nameLast;
  const navLinks = $(".nav-links");
  c.nav.links.forEach((l) => {
    const a = el("a", null, esc(l.label));
    a.href = l.href;
    navLinks.appendChild(a);
  });

  /* ---------- hero ---------- */

  $("#hero-prompt").textContent = c.identity.promptUser + "@" + c.identity.promptHost;
  $("#hero-cmd").textContent = c.hero.terminalCmd;
  $(".hero-name").innerHTML =
    esc(c.identity.nameFirst) + "<br>" +
    '<span class="grad">' + esc(c.identity.nameLast) + "</span>";
  $(".hero-role #hero-role").textContent = REDUCED ? c.hero.terminalOutput : "";
  $(".hero-sub").innerHTML =
    esc(c.hero.subtitleBefore) +
    "<em>" + esc(c.hero.subtitleHighlight) + "</em>" +
    esc(c.hero.subtitleAfter);
  $(".hero-tagline").textContent = c.hero.tagline;

  const btnWrap = $(".hero-buttons");
  c.hero.buttons.forEach((b) => {
    const a = el("a", "btn" + (b.primary ? " primary" : ""), esc(b.label));
    a.href = b.url;
    if (b.url.startsWith("http")) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
    btnWrap.appendChild(a);
  });

  /* ---------- sections ---------- */

  const wrap = $("#sections");

  // About
  const about = el("section", "section", '<div class="section-head">' +
    '<span class="kicker">' + esc(c.about.sub) + "</span>" +
    "<h2>" + esc(c.about.title) + "</h2></div>");
  const aboutBody = el("div", "about-body");
  c.about.body.forEach((line) => {
    aboutBody.appendChild(el("p", line === "TBD" ? "muted" : "", esc(line)));
  });
  about.appendChild(aboutBody);
  about.id = "about";
  wrap.appendChild(about);

  // Career — alternating timeline
  const career = el("section", "section", '<div class="section-head">' +
    '<span class="kicker">' + esc(c.career.sub) + "</span>" +
    "<h2>" + esc(c.career.title) + "</h2></div>");
  const timeline = el("div", "timeline");
  timeline.appendChild(el("div", "tl-line", '<div class="tl-progress" id="tl-progress"></div>'));

  c.career.items.forEach((item) => {
    const node = el("div", "tl-item" + (item.current ? " current" : ""));
    node.appendChild(el("span", "tl-dot"));
    const card = el("div", "tl-card");
    card.appendChild(el("div", "tl-when", esc(item.when)));
    card.appendChild(el("div", "tl-role", esc(item.role)));
    card.appendChild(el("div", "tl-company",
      esc(item.company) +
      (item.current ? ' <span class="badge-now">NOW</span>' : "")));
    if (item.desc) card.appendChild(el("p", "tl-desc", esc(item.desc)));
    node.appendChild(card);
    timeline.appendChild(node);
  });
  career.appendChild(timeline);
  career.id = "career";
  wrap.appendChild(career);

  // Contact — single LinkedIn CTA. Carries .no-anim so the scroll-reveal
  // system never hides it: it must always be visible.
  const contact = el("section", "section", '<div class="section-head">' +
    '<span class="kicker">' + esc(c.contact.sub) + "</span>" +
    "<h2>" + esc(c.contact.title) + "</h2></div>");
  const cta = el("div", "contact-cta no-anim");
  const a = el("a", "btn primary contact-btn",
    esc(c.contact.cta.label) + ' <span class="arrow-ext">\u2197</span>');
  a.href = c.contact.cta.url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  cta.appendChild(a);
  contact.appendChild(cta);
  contact.id = "contact";
  wrap.appendChild(contact);

  // Footer
  $("#footer-text").textContent = c.meta.footer;

  /* ---------- particle canvas ---------- */

  function initParticles() {
    const canvas = $("#bg-canvas");
    const ctx = canvas.getContext("2d");
    let w, h, particles;
    const mouse = { x: -9999, y: -9999 };
    const COUNT = Math.min(90, Math.floor(window.innerWidth / 16));
    const LINK_DIST = 130;
    const COLORS = ["63,185,80", "88,166,255", "163,113,247"];

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    }

    function seed() {
      particles = Array.from({ length: COUNT }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        r: Math.random() * 1.6 + 0.6,
        col: COLORS[Math.floor(Math.random() * COLORS.length)],
      }));
    }

    function frame() {
      ctx.clearRect(0, 0, w, h);

      for (const p of particles) {
        // gentle drift + mouse repulsion
        const dx = p.x - mouse.x, dy = p.y - mouse.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 120 * 120 && d2 > 0.01) {
          const f = (120 - Math.sqrt(d2)) / 120 * 0.02;
          p.vx += dx * f * 0.06;
          p.vy += dy * f * 0.06;
        }
        // clamp speed
        const sp = Math.hypot(p.vx, p.vy);
        if (sp > 0.6) { p.vx = (p.vx / sp) * 0.6; p.vy = (p.vy / sp) * 0.6; }
        if (sp < 0.05) { p.vx *= 1.05; p.vy *= 1.05; }

        p.x += p.vx; p.y += p.vy;
        if (p.x < -20) p.x = w + 20; else if (p.x > w + 20) p.x = -20;
        if (p.y < -20) p.y = h + 20; else if (p.y > h + 20) p.y = -20;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(" + p.col + ",0.55)";
        ctx.fill();
      }

      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const a = particles[i], b = particles[j];
          const dx = a.x - b.x, dy = a.y - b.y;
          const d = Math.hypot(dx, dy);
          if (d < LINK_DIST) {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = "rgba(88,166,255," + (0.14 * (1 - d / LINK_DIST)).toFixed(3) + ")";
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }
      requestAnimationFrame(frame);
    }

    window.addEventListener("resize", () => { resize(); seed(); });
    window.addEventListener("pointermove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
    window.addEventListener("pointerleave", () => { mouse.x = -9999; mouse.y = -9999; });

    resize();
    seed();
    requestAnimationFrame(frame);
  }

  /* ---------- typing effect ---------- */

  function typeText(node, text, speed, done) {
    let i = 0;
    (function tick() {
      node.textContent = text.slice(0, ++i);
      if (i < text.length) setTimeout(tick, speed);
      else if (done) done();
    })();
  }

  function runTyping() {
    const roleNode = $("#hero-role");
    const caret = $("#hero-caret");
    typeText(roleNode, c.hero.terminalOutput, 55, () => {
      caret.classList.add("done");
    });
  }

  /* ---------- scroll-driven animations (GSAP) ---------- */

  function initAnimations() {
    if (!window.gsap || !window.ScrollTrigger || REDUCED) return;
    gsap.registerPlugin(ScrollTrigger);

    // Hero entrance
    const heroItems = document.querySelectorAll("[data-anim]");
    gsap.set(heroItems, { y: 26, opacity: 0 });
    gsap.to(heroItems, {
      y: 0, opacity: 1,
      duration: 0.9,
      ease: "power3.out",
      stagger: 0.12,
      delay: 0.15,
      onComplete: runTyping,
    });
    gsap.from(".scroll-cue", { opacity: 0, duration: 1, delay: 1.6 });

    // Section reveals
    document.querySelectorAll(".section").forEach((section) => {
      const head = section.querySelector(".section-head");
      const rest = [...section.children].filter((n) => n !== head && n !== null);

      gsap.set(head, { y: 30, opacity: 0 });
      gsap.to(head, {
        y: 0, opacity: 1, duration: 0.8, ease: "power3.out",
        scrollTrigger: { trigger: section, start: "top 78%" },
      });

      rest.forEach((node) => {
        if (node.classList.contains("no-anim")) return;   // always visible
        gsap.set(node, { y: 34, opacity: 0 });
        gsap.to(node, {
          y: 0, opacity: 1, duration: 0.8, ease: "power3.out",
          scrollTrigger: { trigger: node, start: "top 85%" },
        });
      });
    });

    // Timeline items slide in from their side
    document.querySelectorAll(".tl-item").forEach((item) => {
      const fromX = item.matches(":nth-child(even)") ? 44 : -44;
      gsap.set(item, { opacity: 0, x: fromX });
      gsap.to(item, {
        opacity: 1, x: 0, duration: 0.75, ease: "power3.out",
        scrollTrigger: { trigger: item, start: "top 82%" },
      });
    });

    // Progress line draws as you scroll the timeline
    gsap.to("#tl-progress", {
      scaleY: 1,
      ease: "none",
      scrollTrigger: {
        trigger: ".timeline",
        start: "top 70%",
        end: "bottom 55%",
        scrub: 0.4,
      },
    });

    // Nav background on scroll
    const nav = $("#site-nav");
    ScrollTrigger.create({
      start: 40,
      onToggle: (self) => nav.classList.toggle("scrolled", self.isActive),
    });
  }

  /* ---------- boot ---------- */

  if (!REDUCED) initParticles();
  initAnimations();

  // If animations are off (reduced motion or GSAP failed to load),
  // make sure content is visible and fully typed.
  if (REDUCED || !window.gsap || !window.ScrollTrigger) {
    $("#hero-role").textContent = c.hero.terminalOutput;
    $("#hero-caret").classList.add("done");
    const nav = $("#site-nav");
    const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 40);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }
})();
