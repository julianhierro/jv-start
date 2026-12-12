/* JV hub editor: auto-tagger + loader. Config comes from window.JV_EDITOR (set per page). */
(function () {
  if (!document.body) return;
  var SKIP = { SCRIPT:1, STYLE:1, NOSCRIPT:1, TEMPLATE:1, BR:1, LINK:1, META:1, HEAD:1 };
  var SVG = "http://www.w3.org/2000/svg";
  function skip(el) {
    return !!(SKIP[el.tagName]
      || (el.namespaceURI === SVG && el.tagName.toLowerCase() !== "svg")
      || (el.closest && el.closest(".jv-toolbar, .jv-launcher"))
      || (el.closest && el.closest("[data-noedit]")));
  }
  var n = 0;
  Array.prototype.forEach.call(document.body.querySelectorAll("*"), function (el) {
    if (skip(el)) return;
    if (!el.hasAttribute("data-eid")) el.setAttribute("data-eid", "e" + (++n));
  });
  var BLOCKSEL = "address,article,aside,blockquote,dd,details,div,dl,dt,fieldset,figcaption,figure,footer,form,h1,h2,h3,h4,h5,h6,header,hgroup,li,main,nav,ol,p,pre,section,summary,table,tbody,td,th,thead,tr,ul";
  function isTextLeaf(el) {
    if (skip(el)) return false;
    if (!(el.textContent || "").replace(/\s+/g, " ").trim()) return false;
    if (el.querySelector(BLOCKSEL)) return false;
    var anchors = el.querySelectorAll("a");
    if (anchors.length) {
      var clone = el.cloneNode(true);
      Array.prototype.forEach.call(clone.querySelectorAll("a"), function (a) { if (a.parentNode) a.parentNode.removeChild(a); });
      if (!(clone.textContent || "").replace(/\s+/g, " ").trim()) return false;
    }
    return true;
  }
  (function walk(el) {
    var c = el.children;
    for (var i = 0; i < c.length; i++) {
      var child = c[i];
      if (skip(child)) continue;
      if (isTextLeaf(child)) child.setAttribute("data-etext", "1");
      else walk(child);
    }
  })(document.body);
  Array.prototype.forEach.call(document.body.querySelectorAll("[data-eid]:not([data-etext])"), function (el) {
    if (skip(el) || el.closest("[data-etext]")) return;
    Array.prototype.slice.call(el.childNodes).forEach(function (node) {
      if (node.nodeType === 3 && node.nodeValue && node.nodeValue.replace(/\s+/g, " ").trim()) {
        var span = document.createElement("span");
        span.setAttribute("data-eid", "e" + (++n));
        span.setAttribute("data-etext", "1");
        node.parentNode.replaceChild(span, node);
        span.appendChild(node);
      }
    });
  });
})();
/* ── fast path ────────────────────────────────────────────────────────────
   The HTML above already contains every published edit (baked at deploy time),
   so a visitor needs no editor and no API call — the page you see first paint
   IS the final page. The editor is fetched only when you're editing.
   If something was published after this file was baked, the tiny check at the
   bottom pulls it in; normally it matches and nothing moves.
------------------------------------------------------------------------- */
(function () {
  var p = new URLSearchParams(location.search);
  var editing = p.get("edit") === "1" || p.get("view") === "preview" || p.get("mecanvas") === "1";
  try { if (window.self !== window.top) editing = true; } catch (e) { editing = true; }

  if (editing) {
    var l = document.createElement("link");
    l.rel = "stylesheet"; l.href = "/assets/editor.css?v=4";
    document.head.appendChild(l);
    var s = document.createElement("script");
    s.src = "/assets/editor.js?v=7";
    document.body.appendChild(s);
    document.querySelectorAll("details").forEach(function (d) { d.open = true; });
    return;
  }

  var cfg = window.JV_EDITOR || {};
  if (!cfg.api || !cfg.site) { if (window.__jvRelease) window.__jvRelease(); return; }
  var baked = window.JV_BAKED_AT || "";
  var CACHE = "jv-edits:" + cfg.site;

  var ATTR_OK = ["href","target","rel","data-buy","src","alt"];
  var byEid = function (id) { return id ? document.querySelector('[data-eid="' + id + '"]') : null; };

  // Same order the editor applies them in: patch, insert, reorder, attrs, remove.
  function applyAll(edits) {
    if (!Array.isArray(edits)) return;
    var patches = [], inserts = [], reorders = [], removals = [], css = [], attrs = [];
    edits.forEach(function (e) {
      if (!e) return;
      if (e.css && e.eid && e.props && (e.d === "m" || e.d === "d")) css.push(e);
      else if (e.insert) inserts.push(e);
      else if (e.reorder) reorders.push(e);
      else if (e.removed && e.eid) removals.push(e.eid);
      else if (e.attrs && e.eid) attrs.push(e);
      else if (e.eid) patches.push(e);
    });
    patches.forEach(function (e) {
      var el = byEid(e.eid); if (!el) return;
      if (typeof e.html === "string") el.innerHTML = e.html;
      if (typeof e.style === "string") el.setAttribute("style", e.style);
    });
    inserts.forEach(function (e) {
      if (!e.id || typeof e.html !== "string" || byEid(e.id)) return;
      var tmp = document.createElement("div"); tmp.innerHTML = e.html.trim();
      var node = tmp.firstElementChild; if (!node) return;
      var after = byEid(e.afterEid), parent = byEid(e.parentEid);
      if (after && after.parentNode) after.parentNode.insertBefore(node, after.nextSibling);
      else if (parent) parent.appendChild(node);
    });
    reorders.forEach(function (e) {
      var c = byEid(e.eid); if (!c || !Array.isArray(e.order)) return;
      e.order.forEach(function (id) { var ch = byEid(id); if (ch && ch.parentElement === c) c.appendChild(ch); });
    });
    attrs.forEach(function (e) {
      var el = byEid(e.eid); if (!el) return;
      var gone = (e.attrs["-removed"] || "").split(",");
      Object.keys(e.attrs).forEach(function (k) {
        if (k === "-removed" || ATTR_OK.indexOf(k) === -1) return;
        el.setAttribute(k, e.attrs[k]);
      });
      gone.forEach(function (k) { if (k && ATTR_OK.indexOf(k) !== -1) el.removeAttribute(k); });
    });
    removals.forEach(function (id) { var el = byEid(id); if (el && el.parentNode) el.parentNode.removeChild(el); });
    if (css.length) {
      var sheet = "", media = { m: "@media (max-width:767px)", d: "@media (min-width:1024px)" };
      ["m", "d"].forEach(function (k) {
        var items = css.filter(function (c) { return c.d === k; });
        if (!items.length) return;
        sheet += media[k] + "{";
        items.forEach(function (c) {
          sheet += '[data-eid="' + c.eid + '"]{';
          Object.keys(c.props).forEach(function (p) { sheet += p + ":" + c.props[p] + " !important;"; });
          sheet += "}";
        });
        sheet += "}";
      });
      if (sheet) { var st = document.createElement("style"); st.textContent = sheet; document.head.appendChild(st); }
    }
  }

  // ── 1. replay the cached copy synchronously, before the browser paints ──
  var cached = null;
  try { cached = JSON.parse(localStorage.getItem(CACHE) || "null"); } catch (e) {}
  if (cached && Array.isArray(cached.edits) && (!baked || cached.updatedAt > baked)) {
    try { applyAll(cached.edits); } catch (e) {}
  }
  // Release the paint-hold here ONLY if the cache gave us the current copy.
  // On a cold visit (no cache yet — i.e. every first-time visitor, which on a
  // thank-you page is everyone) releasing here paints the file's OLD copy and the
  // revalidation below then swaps it in front of them. That was the flash. With no
  // cache we keep holding until the fetch lands, or the 3s safety net fires.
  if (cached && Array.isArray(cached.edits)) { if (window.__jvRelease) window.__jvRelease(); }

  // ── 2. revalidate in the background; only touch the page if it changed ──
  (window.__jvFresh || Promise.resolve(null))
    .then(function (d) {
      if (d && (!d.updatedAt || !Array.isArray(d.edits) || !d.edits.length)) { try { localStorage.setItem(window.__jvFreshKey, window.JV_BAKED_AT || 'none'); } catch (e) {} return; }
      if (!d) return;
      var current = baked && d.updatedAt <= baked;
      try {
        if (current) { localStorage.setItem(window.__jvFreshKey, baked); localStorage.removeItem(CACHE); }
        else { localStorage.setItem(CACHE, JSON.stringify({ updatedAt: d.updatedAt, edits: d.edits })); }
      } catch (e) {}
      if (current) return;                          // the file is already right
      if (cached && cached.updatedAt === d.updatedAt) return;   // already replayed from cache
      applyAll(d.edits);
    })
    .catch(function () {})
    .then(function () { if (window.__jvRelease) window.__jvRelease(); });
})();
