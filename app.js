/* ==========================================================================
   Renderer: imports ALL information from content.json into the page.
   This file is style-agnostic — it only builds the page structure.
   Look & feel lives in style.css; content lives in content.json.
   ========================================================================== */
(function () {
  "use strict";

  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  fetch("content.json")
    .then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    })
    .then(function (d) { render(d); })
    .catch(function (e) {
      document.getElementById("site").innerHTML =
        '<p style="padding:40px;color:#f66">Could not load content.json (' + esc(e.message) + ").</p>";
    });

  function render(d) {
    // <head> bits
    if (d.meta.title) document.title = d.meta.title;
    var md = document.querySelector('meta[name="description"]');
    if (md && d.meta.description) md.setAttribute("content", d.meta.description);

    var id = d.identity || {};
    var hero = d.hero || {};
    var html = [];

    // --- nav ---
    html.push(
      '<nav><div class="wrap">' +
        '<a class="nav-logo" href="#top"><span>~</span> ' +
          esc(id.promptUser || "") + '@' + esc(id.promptHost || "") + ' $</a>' +
        '<ul>' + (d.nav.links || []).map(function (l) {
          return '<li><a href="' + esc(l.href) + '">' + esc(l.label) + "</a></li>";
        }).join("") + "</ul></div></nav>"
    );

    // --- hero ---
    html.push(
      '<header class="hero wrap" id="top">' +
        '<div class="terminal" aria-hidden="true">' +
          '<div class="terminal-bar"><span class="dot r"></span><span class="dot y"></span><span class="dot g"></span></div>' +
          '<div class="terminal-body">' +
            '<div><span class="prompt">$</span> <span class="cmd" id="typed"></span><span class="cursor"></span></div>' +
            '<div class="terminal-out" id="typed-out"><span class="dim">&gt; </span>' + esc(hero.terminalOutput || "") + "</div>" +
          "</div></div>" +
        '<h1 class="hero-name">' + esc(id.nameFirst || "") + ' <span class="grad">' + esc(id.nameLast || "") + "</span></h1>" +
        '<h2 class="hero-sub">' + esc(hero.subtitleBefore || "") +
          '<span class="grad">' + esc(hero.subtitleHighlight || "") + "</span>" +
          esc(hero.subtitleAfter || "") + "</h2>" +
        '<p class="tagline">' + esc(hero.tagline || "") + "</p>" +
        '<div class="hero-links">' + (hero.buttons || []).map(function (b) {
          return '<a class="btn' + (b.primary ? " primary" : "") + '" href="' + esc(b.url) + '"' +
            (/^https?:/.test(b.url) ? ' target="_blank" rel="noopener"' : "") + ">" +
            esc(b.label) + "</a>";
        }).join("") + "</div></header>"
    );

    html.push('<main class="wrap">');

    // --- about ---
    if (d.about) {
      html.push(
        '<section id="about" class="reveal">' +
          "<h2>" + esc(d.about.title) + "</h2>" +
          '<p class="section-sub">' + esc(d.about.sub || "") + "</p>" +
          '<div class="about-card">' + (d.about.body || []).map(function (p) {
            return "<p>" + esc(p) + "</p>";
          }).join("") + "</div></section>"
      );
    }

    // --- career ---
    if (d.career) {
      html.push(
        '<section id="career" class="reveal">' +
          "<h2>" + esc(d.career.title) + "</h2>" +
          '<p class="section-sub">' + esc(d.career.sub || "") + "</p>" +
          '<div class="timeline">' + (d.career.items || []).map(function (it) {
            return '<div class="tl-item' + (it.current ? " current" : "") + '">' +
              '<div class="tl-when">' + esc(it.when) + "</div>" +
              '<div class="tl-role">' + esc(it.role) + ' · <span class="tl-co">' + esc(it.company) + "</span></div>" +
              '<p class="tl-desc">' + esc(it.desc || "") + "</p></div>";
          }).join("") + "</div></section>"
      );
    }

    // --- contact ---
    if (d.contact) {
      html.push(
        '<section id="contact" class="reveal">' +
          "<h2>" + esc(d.contact.title) + "</h2>" +
          '<p class="section-sub">' + esc(d.contact.sub || "") + "</p>" +
          '<div class="contact-grid">' + (d.contact.items || []).map(function (c) {
            return '<a class="contact-card" href="' + esc(c.url) + '" target="_blank" rel="noopener">' +
              '<div class="label">' + esc(c.label) + "</div>" +
              '<div class="value">' + esc(c.value) + "</div></a>";
          }).join("") + "</div></section>"
      );
    }

    html.push("</main>");

    // --- footer ---
    html.push("<footer><div class=\"wrap\">" + esc((d.meta && d.meta.footer) || "") + "</div></footer>");

    document.getElementById("site").innerHTML = html.join("");

    typingEffect(hero);
    scrollReveal();
  }

  // Terminal typing effect: "$ whoami" -> output
  function typingEffect(hero) {
    var typed = document.getElementById("typed");
    var out = document.getElementById("typed-out");
    var text = (hero && hero.terminalCmd) || "whoami";
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      typed.textContent = text;
      out.style.opacity = 1;
      return;
    }
    var i = 0;
    (function type() {
      if (i <= text.length) {
        typed.textContent = text.slice(0, i++);
        setTimeout(type, 90);
      } else {
        setTimeout(function () { out.style.opacity = 1; }, 300);
      }
    })();
  }

  // Scroll-reveal animations
  function scrollReveal() {
    var els = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window)) {
      els.forEach(function (el) { el.classList.add("visible"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add("visible");
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.12 });
    els.forEach(function (el) { io.observe(el); });
  }
})();
