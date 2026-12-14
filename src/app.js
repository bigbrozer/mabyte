import "./i18n.js";
import { hierarchy, treemap, treemapSquarify } from "d3-hierarchy";
import { arc } from "d3-shape";

// The only d3 functions the app uses; bundled from npm, so the built file stays offline.
const d3 = { hierarchy, treemap, treemapSquarify, arc };

{
  const CATS = [
    {
      k: "video",
      c: "#2f54eb",
      x: "avi mkv mp4 mpg mpeg mov wmv webm m4v flv vob ts m2ts 3gp ogv divx rm rmvb",
    },
    {
      k: "audio",
      c: "#e8960c",
      x: "mp3 wma m4a flac wav ogg oga aac opus aiff aif mid midi ape alac",
    },
    {
      k: "image",
      c: "#e0457b",
      x: "jpg jpeg png gif bmp tif tiff webp heic heif raw cr2 nef arw dng psd xcf sai svg ico ithmb kra avif",
    },
    {
      k: "archive",
      c: "#7c5cff",
      x: "rar zip 7z tar gz tgz bz2 xz zst iso part cab dmg img vhd vhdx vmdk qcow2 nhd",
    },
    {
      k: "app",
      c: "#f06a2f",
      x: "exe dll msi sys bin so dylib apk deb rpm jar appimage sims3pack package sim dbc ebc 8bf p3m dat pak ttf otf ttc woff woff2 pfb pcf",
    },
    {
      k: "doc",
      c: "#0f9e99",
      x: "pdf doc docx odt rtf txt md xls xlsx ods csv ppt pptx odp epub mobi html htm json xml js ts py c h cpp java go rs sh css sql",
    },
    { k: "other", c: "#8b93a7", x: "" },
  ];
  const EXT = {};
  CATS.forEach((c, i) =>
    c.x.split(" ").forEach((e) => e && (EXT[e] = i)),
  );
  const OTHER = CATS.length - 1;
  const $ = (id) => document.getElementById(id);
  const svg = $("map"),
    tip = $("tip");
  const store = {
    get(k, d) {
      try {
        return localStorage.getItem("diskmap." + k) ?? d;
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem("diskmap." + k, v);
      } catch (e) {}
    },
  };

  /* ---------- i18n ---------- */
  const I18N = window.MABYTE_I18N || { en: {} };
  function pickLang() {
    const want = [
      store.get("lang", ""),
      document.documentElement.dataset.lang || "",
      ...(navigator.languages || [navigator.language || ""]),
    ];
    for (const w of want) {
      const l = String(w).toLowerCase();
      if (I18N[l]) return l;
      const b = l.split("-")[0];
      if (I18N[b]) return b;
    }
    return "en";
  }
  let lang = pickLang();
  const t = (k, v = {}) =>
    String(I18N[lang]?.[k] ?? I18N.en?.[k] ?? k).replace(
      /\{(\w+)\}/g,
      (_, x) => v[x] ?? "",
    );
  const cn = (k) => t("cat_" + CATS[k].k);
  const nf = (x, d) =>
    x.toLocaleString(lang, {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    });
  function applyStatic() {
    document.documentElement.lang = lang;
    document
      .querySelectorAll("[data-i18n]")
      .forEach((e) => (e.textContent = t(e.dataset.i18n)));
    document
      .querySelectorAll("[data-i18n-html]")
      .forEach((e) => (e.innerHTML = t(e.dataset.i18nHtml)));
    document
      .querySelectorAll("[data-i18n-ph]")
      .forEach((e) => (e.placeholder = t(e.dataset.i18nPh)));
    document
      .querySelectorAll("[data-i18n-title]")
      .forEach((e) => (e.title = t(e.dataset.i18nTitle)));
    document
      .querySelectorAll("[data-i18n-aria]")
      .forEach((e) =>
        e.setAttribute("aria-label", t(e.dataset.i18nAria)),
      );
    document.title = t("titleOf", {
      name: root ? label(root) : t("tagline"),
    });
  }
  const sel_ = $("lang");
  sel_.innerHTML = Object.keys(I18N)
    .map(
      (k) => `<option value="${k}">${esc(I18N[k]._name || k)}</option>`,
    )
    .join("");
  sel_.value = lang;
  sel_.onchange = () => {
    lang = sel_.value;
    store.set("lang", lang);
    applyStatic();
    renderSaved();
    if (root) {
      header();
      draw(false);
      panel();
      crumbs();
      tree();
      renderMarks();
      if (q.value.trim().length > 1 && res.classList.contains("open"))
        search();
    }
  };

  function esc(s) {
    return String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  }
  const fmt = (b) => {
    const u = t("units").split(" ");
    if (b < 1000) return b + " " + u[0];
    let i = 0;
    do {
      b /= 1000;
      i++;
    } while (b >= 1000 && i < u.length - 1);
    return nf(b, b >= 100 ? 0 : b >= 10 ? 1 : 2) + " " + u[i];
  };
  const num = (n) => n.toLocaleString(lang);
  const pct = (a, b) => (b ? (a / b) * 100 : 0);
  const pf = (p) =>
    t("pct", {
      n: p >= 10 ? nf(p, 0) : p >= 1 ? nf(p, 1) : p > 0 ? "<1" : "0",
    });
  const catOf = (name) => {
    const k = name.lastIndexOf(".");
    return k > 0
      ? (EXT[name.slice(k + 1).toLowerCase()] ?? OTHER)
      : OTHER;
  };

  let marks = new Set(),
    mkT;
  let nodes = [],
    root = null,
    focus = null,
    sel = null,
    view = store.get("view", "tree"),
    levels = +store.get("levels", "3"),
    hl = -1;
  const expanded = new Set(),
    limits = new Map();

  /* ---------- data ---------- */
  function fromTree(arr) {
    if (!Array.isArray(arr)) arr = [arr];
    let tops = arr.filter((x) => x && x.type && x.type !== "report");
    if (!tops.length) throw new Error(t("noEntries"));
    let top =
      tops.length > 1
        ? { type: "directory", name: t("several"), contents: tops }
        : tops[0];
    const recs = [],
      st = [[top, -1]];
    while (st.length) {
      const [n, p] = st.pop(),
        i = recs.length,
        d = n.type === "directory";
      recs.push([
        p,
        String(n.name ?? ""),
        d ? 0 : +n.size || 0,
        d ? 1 : 0,
      ]);
      if (d && n.contents)
        for (let k = n.contents.length - 1; k >= 0; k--)
          st.push([n.contents[k], i]);
    }
    return recs;
  }
  function build(recs) {
    if (!recs.length || !recs[0][3])
      recs = [
        [-1, ".", 0, 1],
        ...recs.map((r, i) => [i ? r[0] + 1 : 0, r[1], r[2], r[3]]),
      ];
    nodes = recs.map((r, i) => ({
      i,
      name: r[1],
      s: r[3] ? 0 : +r[2] || 0,
      dir: !!r[3],
      p: r[0],
      kids: null,
      parent: null,
      depth: 0,
      files: 0,
      dirs: 0,
      cats: r[3] ? new Float64Array(CATS.length) : null,
      cat: r[3] ? -1 : catOf(r[1]),
    }));
    for (let i = 1; i < nodes.length; i++) {
      const n = nodes[i],
        p = nodes[n.p];
      if (!p || n.p >= i) throw new Error(t("badOrder"));
      n.parent = p;
      (p.kids || (p.kids = [])).push(n);
      n.depth = p.depth + 1;
    }
    for (let i = nodes.length - 1; i > 0; i--) {
      const n = nodes[i],
        p = n.parent;
      p.s += n.s;
      if (n.dir) {
        for (let k = 0; k < CATS.length; k++) p.cats[k] += n.cats[k];
        p.files += n.files;
        p.dirs += n.dirs + 1;
      } else {
        p.cats[n.cat] += n.s;
        p.files++;
      }
    }
    for (const n of nodes) {
      if (n.kids) n.kids.sort((a, b) => b.s - a.s);
      if (n.dir) {
        let m = OTHER,
          v = -1;
        n.cats.forEach((x, k) => {
          if (x > v) {
            v = x;
            m = k;
          }
        });
        n.cat = m;
      }
    }
    root = nodes[0];
    expanded.clear();
    limits.clear();
    expanded.add(root.i);
    focus = sel = root;
    hl = -1;
    marks = new Set();
    q.value = "";
    res.classList.remove("open");
    document.body.classList.add("has-map");
    header();
    setFocus(root);
  }
  const label = (n) =>
    n === root && (n.name === "." || !n.name) ? t("root") : n.name;
  const pathOf = (n) => {
    const a = [];
    for (let x = n; x; x = x.parent) a.push(x.name);
    return a.reverse().join("/").replace(/^\/\//, "/");
  };

  /* ---------- highlighting ---------- */
  const isDesc = (a, b) => {
    for (let x = a.parent; x; x = x.parent) if (x === b) return true;
    return false;
  };
  const markedAnc = (n) => {
    for (let x = n.parent; x; x = x.parent) if (marks.has(x.i)) return x;
    return null;
  };
  function toggleMark(n) {
    if (!n || markedAnc(n)) return;
    if (marks.has(n.i)) marks.delete(n.i);
    else {
      if (n.dir)
        for (const id of [...marks])
          if (isDesc(nodes[id], n)) marks.delete(id);
      marks.add(n.i);
    }
    marksChanged(true);
  }
  function marksChanged(save) {
    mark();
    panel();
    tree();
    renderMarks();
    if (save) {
      clearTimeout(mkT);
      mkT = setTimeout(saveMarks, 300);
    }
  }
  function saveMarks() {
    mkT = null;
    const m = metas.find((x) => x.id === current);
    if (m && db) {
      m.marks = [...marks];
      putMeta(m).then(renderSaved, () => {});
    }
  }

  /* Back to the welcome screen (hero): unload the map, keep it saved. */
  function goHome() {
    if (mkT) {
      clearTimeout(mkT);
      saveMarks();
    }
    nodes = [];
    root = focus = sel = null;
    current = null;
    hl = -1;
    marks = new Set();
    expanded.clear();
    limits.clear();
    q.value = "";
    res.classList.remove("open");
    tip.classList.remove("on");
    svg.innerHTML = "";
    $("tree").innerHTML = "";
    $("mkbar").hidden = true;
    document.body.classList.remove("has-map", "has-marks");
    document.title = t("titleOf", { name: t("tagline") });
    renderSaved();
    scrollTo(0, 0);
  }

  /* ---------- header ---------- */
  function header() {
    const c = [...root.cats]
      .map((v, k) => [v, k])
      .sort((a, b) => b[0] - a[0])[0];
    let lf = null;
    for (const n of nodes) if (!n.dir && (!lf || n.s > lf.s)) lf = n;
    const bigDir = (root.kids || []).find((k) => k.dir);
    $("headline").textContent = root.s
      ? t("headline", {
          cat: cn(c[1]),
          pct: pf(pct(c[0], root.s)),
          total: fmt(root.s),
        })
      : t("noSizes");
    $("subline").textContent = root.s
      ? bigDir
        ? t("biggest", {
            name: bigDir.name,
            size: fmt(bigDir.s),
            pct: pf(pct(bigDir.s, root.s)),
          })
        : ""
      : t("noSizesSub");
    const figs = [
      [t("total"), fmt(root.s)],
      [t("files"), num(root.files)],
      [t("folders"), num(root.dirs)],
      [t("largest"), lf ? fmt(lf.s) : "–"],
    ];
    $("figs").innerHTML = figs
      .map(
        (f) =>
          `<div class="bg-cob-2 px-4 py-3"><span class="block text-xs opacity-80">${esc(f[0])}</span><b class="block font-head text-3xl leading-[1.2] font-[650] tracking-[-0.015em] wrap-anywhere">${esc(f[1])}</b></div>`,
      )
      .join("");
    document.title = t("titleOf", { name: label(root) });
  }

  /* ---------- navigation ---------- */
  function setFocus(n, s) {
    if (!n || !n.dir) return;
    focus = n;
    sel = s || n;
    for (let x = n; x; x = x.parent) expanded.add(x.i);
    draw(true);
    panel();
    crumbs();
    tree();
  }
  function reveal(n) {
    if (n.dir) setFocus(n);
    else setFocus(n.parent, n);
  }
  function up() {
    if (focus.parent) setFocus(focus.parent, focus);
  }
  function crumbs() {
    const a = [];
    for (let x = focus; x; x = x.parent) a.unshift(x);
    $("crumbs").innerHTML = a
      .map(
        (x, k) =>
          (k ? '<i class="flex-none text-mute not-italic">/</i>' : "") +
          `<button class="min-h-11 rounded-lg p-2 font-medium whitespace-nowrap text-mute last:font-semibold last:text-ink hover:bg-zone" data-i="${x.i}">${esc(label(x))}</button>`,
      )
      .join("");
    $("crumbs").scrollLeft = 1e6;
    $("up").disabled = !focus.parent;
  }

  /* ---------- map ---------- */
  const trunc = (s, w, px = 6.8) => {
    const m = Math.floor(w / px);
    return s.length <= m ? s : m > 3 ? s.slice(0, m - 1) + "…" : "";
  };
  function colorOf(n) {
    return CATS[n.cat]?.c || CATS[OTHER].c;
  }
  function draw(anim) {
    if (!root) return;
    const W = svg.clientWidth,
      H = svg.clientHeight;
    if (!W || !H) return;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = view === "sun" ? sun(W, H) : treemap(W, H);
    mark();
    if (anim) {
      svg.classList.remove("in");
      void svg.getBoundingClientRect();
      svg.classList.add("in");
    }
  }
  function treemap(W, H) {
    const f = focus,
      fd = f.depth,
      open = (d) => d.dir && d.kids && d.depth - fd < levels;
    if (!f.s)
      return `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="mut">${esc(t("empty"))}</text>`;
    const h = d3
      .hierarchy(f, (d) =>
        open(d) ? d.kids.filter((k) => k.s > 0) : null,
      )
      .sum((d) => (open(d) ? 0 : d.s));
    d3
      .treemap()
      .tile(d3.treemapSquarify.ratio(1.25))
      .size([W, H])
      .round(true)
      .paddingInner(2)
      .paddingOuter(3)
      .paddingTop((n) =>
        n.depth && n.children && n.y1 - n.y0 > 46 && n.x1 - n.x0 > 70
          ? 20
          : 3,
      )(h);
    let o = "";
    h.each((n) => {
      if (!n.depth) return;
      const d = n.data,
        x = n.x0,
        y = n.y0,
        w = n.x1 - n.x0,
        hh = n.y1 - n.y0;
      if (w < 2 || hh < 2) return;
      if (n.children) {
        const s =
          w > 70 && hh > 46
            ? trunc(`${d.name}  ${fmt(d.s)}`, w - 12)
            : "";
        o += `<g class="dir" data-i="${d.i}"><rect class="fr" x="${x}" y="${y}" width="${w}" height="${hh}" rx="4"/>${s ? `<text class="hd" x="${x + 6}" y="${y + 14}">${esc(s)}</text>` : ""}</g>`;
      } else {
        const s = w > 44 && hh > 18 ? trunc(d.name, w - 10) : "",
          z = hh > 34 && w > 44 ? fmt(d.s) : "";
        o +=
          `<g class="leaf ${d.dir ? " dir" : ""}" data-i="${d.i}" data-c="${d.cat}"><rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="2" fill="${colorOf(d)}"${d.dir ? ' fill-opacity=".72"' : ""}/>` +
          (s
            ? `<text class="lt ${d.dir ? " b" : ""}" x="${x + 5}" y="${y + 15}">${esc(s)}</text>`
            : "") +
          (z
            ? `<text class="lt" x="${x + 5}" y="${y + 30}" opacity=".8">${esc(z)}</text>`
            : "") +
          "</g>";
      }
    });
    return o;
  }
  function sun(W, H) {
    const R = Math.min(W, H) / 2 - 10,
      r0 = Math.max(46, R * 0.2),
      ring = (R - r0) / levels,
      cx = W / 2,
      cy = H / 2,
      arcs = [];
    (function rec(n, a0, a1, d) {
      if (d) arcs.push([n, a0, a1, d]);
      if (d >= levels || !n.dir || !n.kids || !n.s) return;
      let a = a0;
      const k = (a1 - a0) / n.s;
      for (const c of n.kids) {
        const w = c.s * k;
        if (w < 0.004) break;
        rec(c, a, a + w, d + 1);
        a += w;
      }
    })(focus, 0, 2 * Math.PI, 0);
    const arc = d3
      .arc()
      .padAngle(0.004)
      .padRadius(R / 2)
      .cornerRadius(3);
    let o = `<g transform="translate(${cx},${cy})">`;
    for (const [n, a0, a1, d] of arcs) {
      const ir = r0 + (d - 1) * ring + 1,
        or = r0 + d * ring - 1,
        mid = (a0 + a1) / 2,
        rm = (ir + or) / 2;
      o += `<g class="leaf ${n.dir ? " dir" : ""}" data-i="${n.i}" data-c="${n.cat}"><path d="${arc({ innerRadius: ir, outerRadius: or, startAngle: a0, endAngle: a1 })}" fill="${colorOf(n)}"${n.dir ? ` fill-opacity="${(1 - 0.12 * (d - 1)).toFixed(2)}"` : ""}/>`;
      if ((a1 - a0) * rm > 15 && ring > 44) {
        const deg = (mid * 180) / Math.PI,
          s = trunc(n.name, ring - 10, 6.6);
        if (s)
          o += `<text class="lt ${n.dir ? " b" : ""}" transform="rotate(${deg - 90}) translate(${rm},0) rotate(${deg < 180 ? 0 : 180})" text-anchor="middle" dy="4">${esc(s)}</text>`;
      }
      o += "</g>";
    }
    o += `<g data-up="1"><circle class="ctr" r="${r0 - 4}"/><text class="big" text-anchor="middle" dy="2">${esc(fmt(focus.s))}</text><text class="mut" text-anchor="middle" dy="22">${esc(trunc(label(focus), 2 * r0 - 24))}</text>${focus.parent ? `<text class="mut" text-anchor="middle" dy="-24">${esc(t("upShort"))}</text>` : ""}</g></g>`;
    return o;
  }
  function mark() {
    svg
      .querySelectorAll(".sel")
      .forEach((e) => e.classList.remove("sel"));
    if (sel && sel !== focus) {
      const e = svg.querySelector(`[data-i="${sel.i}"]`);
      if (e) e.classList.add("sel");
    }
    svg.querySelectorAll(".leaf").forEach((e) => {
      e.firstChild.style.opacity =
        hl < 0 || +e.dataset.c === hl ? "" : ".16";
    });
    svg.querySelectorAll(".mk").forEach((e) => e.classList.remove("mk"));
    for (const id of marks) {
      const e = svg.querySelector(`[data-i="${id}"]`);
      if (e) e.classList.add("mk");
    }
    svg.classList.toggle(
      "inmk",
      !!focus && (marks.has(focus.i) || !!markedAnc(focus)),
    );
  }
  const nodeAt = (e) => {
    const g = e.target.closest("[data-i]");
    return g ? nodes[+g.dataset.i] : null;
  };
  svg.addEventListener("click", (e) => {
    if (e.target.closest("[data-up]")) {
      up();
      return;
    }
    const n = nodeAt(e);
    if (!n) return;
    if (e.shiftKey) {
      toggleMark(n);
      return;
    }
    if (n.dir && n !== focus) setFocus(n);
    else {
      sel = n;
      mark();
      panel();
    }
  });
  svg.addEventListener("pointermove", (e) => {
    const n = nodeAt(e);
    if (!n) {
      tip.classList.remove("on");
      return;
    }
    tip.innerHTML = `<b class="block text-md wrap-anywhere">${esc(n.name)}</b>${esc(fmt(n.s))} · ${esc(t("ofName", { pct: pf(pct(n.s, focus.s)), name: label(focus) }))}${n.dir ? " · " + esc(t(n.files === 1 ? "nFile" : "nFiles", { n: num(n.files) })) : ""}<span class="block opacity-75 wrap-anywhere">${esc(cn(n.cat))}</span>`;
    const r = svg.getBoundingClientRect(),
      tw = tip.offsetWidth,
      th = tip.offsetHeight;
    let x = e.clientX - r.left + 14,
      y = e.clientY - r.top + 14;
    if (x + tw > r.width) x = e.clientX - r.left - tw - 14;
    if (y + th > r.height) y = e.clientY - r.top - th - 14;
    tip.style.transform = `translate(${Math.max(0, x)}px,${Math.max(0, y)}px)`;
    tip.style.left = tip.style.top = "0";
    tip.classList.add("on");
  });
  svg.addEventListener("pointerleave", () => tip.classList.remove("on"));
  const ro = new ResizeObserver(() => draw(false));
  ro.observe(svg);

  /* ---------- side panel ---------- */
  function panel() {
    const n = sel,
      par = n.parent,
      isF = n === focus,
      isM = marks.has(n.i),
      cov = markedAnc(n);
    $("sel").innerHTML =
      `<p class="text-xs text-mute">${esc(n.dir ? (isF ? t("curFolder") : t("folder")) : t("file") + " · " + cn(n.cat))}${isM || cov ? ` <span class="ml-1 inline-block rounded-full bg-mk px-2 font-semibold text-on-mk">${esc(t("markedTag"))}</span>` : ""}</p><h2 class="mt-0.5 mb-1 text-3xl leading-[1.15] wrap-anywhere">${esc(label(n))}</h2><p class="mb-3 text-xs text-mute wrap-anywhere">${esc(pathOf(n))}</p>
   <div class="font-head text-6xl leading-[1.1] font-semibold">${esc(fmt(n.s))}</div>
   <div class="mt-2.5 mb-1.5 h-2 overflow-hidden rounded-sm bg-zone"><i class="block h-full rounded-sm bg-cob" style="width:${Math.min(100, pct(n.s, par ? par.s : n.s)).toFixed(2)}%"></i></div>
   <p class="text-sm text-mute">${par ? esc(t("ofName", { pct: pf(pct(n.s, par.s)), name: label(par) })) + " · " : ""}${esc(t("ofAll", { pct: pf(pct(n.s, root.s)) }))}</p>
   ${n.dir ? `<div class="my-3.5 grid grid-cols-2 gap-2"><div class="rounded-lg bg-zone px-2.5 py-2"><span class="block text-xs text-mute">${esc(t("files"))}</span><b class="text-lg wrap-anywhere">${num(n.files)}</b></div><div class="rounded-lg bg-zone px-2.5 py-2"><span class="block text-xs text-mute">${esc(t("folders"))}</span><b class="text-lg wrap-anywhere">${num(n.dirs)}</b></div></div>` : `<div class="my-3.5 grid grid-cols-2 gap-2"><div class="rounded-lg bg-zone px-2.5 py-2"><span class="block text-xs text-mute">${esc(t("bytes"))}</span><b class="text-lg wrap-anywhere">${num(n.s)}</b></div><div class="rounded-lg bg-zone px-2.5 py-2"><span class="block text-xs text-mute">${esc(t("folder"))}</span><b class="text-lg wrap-anywhere">${esc(trunc(label(par), 120))}</b></div></div>`}
   <div class="flex flex-wrap gap-2">${n.dir && !isF ? `<button class="pb pb-main" id="go">${esc(t("openFolder"))}</button>` : ""}${!n.dir ? `<button class="pb" id="back">${esc(t("selectFolder"))}</button>` : ""}<button class="pb" id="cp">${esc(t("copyPath"))}</button></div>
   <button class="pb pb-mk ${isM || cov ? " on" : ""}" id="mk" type="button" ${cov ? "disabled" : ""} aria-pressed="${isM || !!cov}">${MKICON}${esc(cov ? t("markedVia", { name: label(cov) }) : t(isM ? "unmark" : "mark"))}</button>`;
    $("mk").onclick = () => toggleMark(n);
    $("go") && ($("go").onclick = () => setFocus(n));
    $("back") &&
      ($("back").onclick = () => {
        sel = focus;
        mark();
        panel();
      });
    $("cp").onclick = (e) => copy(pathOf(n), e.currentTarget);
    const f = focus,
      rows = f.dir
        ? [...f.cats]
            .map((v, k) => [v, k])
            .filter((r) => r[0] > 0)
            .sort((a, b) => b[0] - a[0])
        : [];
    $("types-h").textContent = t("fills", { name: label(f) });
    $("types").innerHTML =
      rows
        .map(
          ([v, k]) =>
            `<button data-k="${k}" class="row gap-y-0.5 p-1.5 ${hl === k ? " on" : ""}" title="${esc(t("filterType"))}"><span class="dot" style="background:${CATS[k].c}"></span><span>${esc(cn(k))}</span><em class="row-meta">${esc(fmt(v))} · ${esc(pf(pct(v, f.s)))}</em><span class="col-span-2 col-start-2 h-1.5 overflow-hidden rounded-[3px] bg-zone"><i class="block h-full rounded-[3px]" style="width:${pct(v, rows[0][0]).toFixed(2)}%;background:${CATS[k].c}"></i></span></button>`,
        )
        .join("") || `<p class="text-sm text-mute">${esc(t("noFiles"))}</p>`;
    const top = [];
    (function walk(x) {
      if (!x.dir) {
        top.push(x);
        return;
      }
      if (x.kids) for (const k of x.kids) walk(k);
    })(f);
    top.sort((a, b) => b.s - a.s);
    $("big-h").textContent = t("largestIn", { name: label(f) });
    $("big").innerHTML =
      top
        .slice(0, 10)
        .map(
          (x) =>
            `<button class="row gap-y-0.5 p-1.5" data-i="${x.i}" title="${esc(pathOf(x))}"><span class="dot" style="background:${colorOf(x)}"></span><span class="truncate">${esc(x.name)}</span><em class="row-meta">${esc(fmt(x.s))}</em></button>`,
        )
        .join("") || `<p class="text-sm text-mute">${esc(t("noFiles"))}</p>`;
  }
  $("types").addEventListener("click", (e) => {
    const b = e.target.closest("[data-k]");
    if (!b) return;
    const k = +b.dataset.k;
    hl = hl === k ? -1 : k;
    mark();
    panel();
  });
  $("types").addEventListener("pointerover", (e) => {
    const b = e.target.closest("[data-k]");
    if (b && hl < 0) {
      svg
        .querySelectorAll(".leaf")
        .forEach(
          (g) =>
            (g.firstChild.style.opacity =
              +g.dataset.c === +b.dataset.k ? "" : ".16"),
        );
    }
  });
  $("types").addEventListener("pointerleave", () => mark());
  $("big").addEventListener("click", (e) => {
    const b = e.target.closest("[data-i]");
    if (b) reveal(nodes[+b.dataset.i]);
  });
  function copy(s, btn) {
    const done = (m) => {
      const o = btn.textContent;
      btn.textContent = m;
      setTimeout(() => (btn.textContent = o), 1400);
    };
    try {
      navigator.clipboard.writeText(s).then(
        () => done(t("copied")),
        () => done(t("copyBlocked")),
      );
    } catch (e) {
      done(t("copyBlocked"));
    }
  }
  document
    .querySelectorAll("[data-copy]")
    .forEach(
      (b) => (b.onclick = () => copy($(b.dataset.copy).textContent, b)),
    );

  /* ---------- folder tree ---------- */
  const chev =
    '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const MKICON =
    '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4.5 8.2 7 10.6l4.6-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function tree() {
    const out = [],
      inside = new Set();
    for (const id of marks)
      for (let x = nodes[id].parent; x; x = x.parent) inside.add(x.i);
    (function rows(n, l, cov) {
      const kids = n.kids || [],
        openN = expanded.has(n.i),
        par = n.parent;
      const w = par ? pct(n.s, par.s) : 100;
      const isM = marks.has(n.i),
        st = isM || cov ? "true" : inside.has(n.i) ? "mixed" : "false";
      out.push(
        `<div class="tr group ${n === focus ? " on" : ""} ${isM ? " mk" : cov ? " cv" : ""}" role="treeitem" style="--l:${l}" ${n.dir ? `aria-expanded="${openN}"` : ""}><button class="ck" type="button" role="checkbox" aria-checked="${st}" data-mk="${n.i}"${cov ? ' aria-disabled="true"' : ""} title="${esc(cov ? t("markedVia", { name: label(cov) }) : t(isM ? "unmark" : "mark"))}" aria-label="${esc(t("mark"))}: ${esc(label(n))}"><i>${st === "true" ? '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 7.3 5.7 10 11 4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' : st === "mixed" ? '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 7h7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>' : ""}</i></button><div class="flex items-center gap-0.5 pl-[calc(var(--l)*18px+4px)]">${n.dir && kids.length ? `<button class="tw" data-t="${n.i}" aria-expanded="${openN}" aria-label="${esc(t(openN ? "collapse" : "expand", { name: n.name }))}">${chev}</button>` : '<span class="w-9 flex-none"></span>'}<button class="nm" data-i="${n.i}"><span class="dot" style="background:${colorOf(n)}${n.dir ? ";opacity:.72" : ""}"></span>${esc(label(n))}${n.dir ? "/" : ""}</button></div><div class="h-2 overflow-hidden rounded-sm bg-zone group-[.on]:bg-bg"><i class="block h-full rounded-sm" style="width:${w.toFixed(2)}%;background:${colorOf(n)}"></i></div><div class="text-right font-medium tabular-nums">${esc(fmt(n.s))}</div><div class="text-right text-sm whitespace-nowrap text-mute tabular-nums max-[640px]:hidden">${n.dir ? esc(t(n.files === 1 ? "nFile" : "nFiles", { n: num(n.files) })) : ""}</div></div>`,
      );
      if (n.dir && openN) {
        const lim = limits.get(n.i) || 40;
        kids
          .slice(0, lim)
          .forEach((k) => rows(k, l + 1, cov || (isM ? n : null)));
        if (kids.length > lim)
          out.push(
            `<div class="tr" style="--l:${l + 1}"><span></span><div class="flex items-center gap-0.5 pl-[calc(var(--l)*18px+4px)]"><span class="w-9 flex-none"></span><button class="min-h-11 px-2.5 font-medium text-hi" data-m="${n.i}">${esc(t("more", { a: num(Math.min(100, kids.length - lim)), b: num(kids.length - lim) }))}</button></div></div>`,
          );
      }
    })(root, 0, null);
    $("tree").innerHTML = out.join("");
  }
  $("tree").addEventListener("click", (e) => {
    const mk = e.target.closest("[data-mk]"),
      tw = e.target.closest("[data-t]"),
      m = e.target.closest("[data-m]"),
      b = e.target.closest(".nm");
    if (mk) toggleMark(nodes[+mk.dataset.mk]);
    else if (tw) {
      const i = +tw.dataset.t;
      expanded.has(i) ? expanded.delete(i) : expanded.add(i);
      tree();
    } else if (m) {
      const i = +m.dataset.m;
      limits.set(i, (limits.get(i) || 40) + 100);
      tree();
    } else if (b) {
      reveal(nodes[+b.dataset.i]);
      svg.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  });

  /* ---------- search ---------- */
  const q = $("q"),
    res = $("results");
  let hits = [],
    act = 0,
    qt;
  function search() {
    const s = q.value.trim().toLowerCase();
    if (s.length < 2 || !root) {
      res.classList.remove("open");
      return;
    }
    hits = nodes
      .filter((n) => n !== root && n.name.toLowerCase().includes(s))
      .sort((a, b) => b.s - a.s);
    const total = hits.length;
    hits = hits.slice(0, 60);
    act = 0;
    res.innerHTML = hits.length
      ? hits
          .map(
            (n, k) =>
              `<button data-k="${k}" class="row px-2.5 py-2 ${k ? "" : " act"}" role="option"><span class="dot" style="background:${colorOf(n)}"></span><span><span class="block truncate">${esc(n.name)}${n.dir ? "/" : ""}</span><small class="block truncate text-xs text-mute">${esc(pathOf(n.parent))}</small></span><em class="row-meta">${esc(fmt(n.s))}</em></button>`,
          )
          .join("") +
        (total > 60
          ? `<p class="mx-2.5 my-2 text-sm text-mute">${esc(t("topMatches", { n: num(total) }))}</p>`
          : "")
      : `<p class="mx-2.5 my-2 text-sm text-mute">${esc(t("noMatch"))}</p>`;
    res.classList.add("open");
  }
  q.addEventListener("input", () => {
    clearTimeout(qt);
    qt = setTimeout(search, 120);
  });
  q.addEventListener(
    "focus",
    () => q.value.trim().length > 1 && search(),
  );
  q.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      res.classList.remove("open");
      q.blur();
      e.stopPropagation();
    }
    if (!hits.length || !res.classList.contains("open")) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      act =
        (act + (e.key === "ArrowDown" ? 1 : hits.length - 1)) %
        hits.length;
      res
        .querySelectorAll("button")
        .forEach((b, k) => b.classList.toggle("act", k === act));
      res.querySelector(".act")?.scrollIntoView({ block: "nearest" });
    }
    if (e.key === "Enter") {
      e.preventDefault();
      pick(act);
    }
  });
  function pick(k) {
    const n = hits[k];
    if (!n) return;
    res.classList.remove("open");
    reveal(n);
  }
  res.addEventListener("click", (e) => {
    const b = e.target.closest("[data-k]");
    if (b) pick(+b.dataset.k);
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".find")) res.classList.remove("open");
  });

  /* ---------- controls ---------- */
  $("up").onclick = up;
  $("crumbs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-i]");
    if (b) setFocus(nodes[+b.dataset.i]);
  });
  function setView(v) {
    view = v;
    store.set("view", v);
    $("v-tree").setAttribute("aria-pressed", v === "tree");
    $("v-sun").setAttribute("aria-pressed", v === "sun");
    draw(true);
  }
  $("v-tree").onclick = () => setView("tree");
  $("v-sun").onclick = () => setView("sun");
  $("levels").addEventListener("click", (e) => {
    const b = e.target.closest("[data-l]");
    if (!b) return;
    levels = +b.dataset.l;
    store.set("levels", levels);
    $("levels")
      .querySelectorAll("button")
      .forEach((x) => x.setAttribute("aria-pressed", x === b));
    draw(true);
  });
  $("levels")
    .querySelectorAll("button")
    .forEach((x) =>
      x.setAttribute("aria-pressed", +x.dataset.l === levels),
    );
  $("v-tree").setAttribute("aria-pressed", view === "tree");
  $("v-sun").setAttribute("aria-pressed", view === "sun");
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input,textarea,select")) return;
    if (document.querySelector("dialog[open]")) return;
    if (e.key === "Escape" || e.key === "Backspace") {
      if (focus && focus.parent) {
        e.preventDefault();
        up();
      }
    }
    if (e.key === "/") {
      e.preventDefault();
      q.focus();
    }
    if (
      (e.key === "m" || e.key === "M") &&
      sel &&
      root &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      e.preventDefault();
      toggleMark(sel);
    }
  });

  /* ---------- saved maps (IndexedDB, gzip when available) ---------- */
  let db = null,
    metas = [],
    current = null;
  const idb = (stores, mode, fn) =>
    new Promise((ok, ko) => {
      const tx = db.transaction(stores, mode);
      let out;
      try {
        out = fn(tx);
      } catch (e) {
        ko(e);
        return;
      }
      tx.oncomplete = () => ok(out && "result" in out ? out.result : out);
      tx.onerror = tx.onabort = () =>
        ko(tx.error || new Error("IndexedDB"));
    });
  function openDB() {
    return new Promise((ok, ko) => {
      let r;
      try {
        r = indexedDB.open("diskmap", 1);
      } catch (e) {
        ko(e);
        return;
      }
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains("meta"))
          d.createObjectStore("meta", { keyPath: "id" });
        if (!d.objectStoreNames.contains("data"))
          d.createObjectStore("data");
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
      r.onblocked = () => ko(new Error("blocked"));
    });
  }
  async function pack(s) {
    if (window.CompressionStream) {
      try {
        const z = new Blob([s])
          .stream()
          .pipeThrough(new CompressionStream("gzip"));
        return { z: 1, b: await new Response(z).arrayBuffer() };
      } catch (e) {}
    }
    return { z: 0, b: s };
  }
  async function unpack(v) {
    if (!v) throw new Error("missing data");
    if (!v.z) return v.b;
    return await new Response(
      new Blob([v.b])
        .stream()
        .pipeThrough(new DecompressionStream("gzip")),
    ).text();
  }
  async function listSaved() {
    if (!db) return [];
    const all = await idb("meta", "readonly", (tx) =>
      tx.objectStore("meta").getAll(),
    );
    return (all || []).sort((a, b) => b.opened - a.opened);
  }
  async function saveMap(meta, recsText) {
    const v = await pack(recsText);
    meta.bytes = v.z ? v.b.byteLength : v.b.length * 2;
    await idb(["meta", "data"], "readwrite", (tx) => {
      tx.objectStore("meta").put(meta);
      tx.objectStore("data").put(v, meta.id);
    });
  }
  const putMeta = (m) =>
    idb("meta", "readwrite", (tx) => tx.objectStore("meta").put(m));
  const delMap = (id) =>
    idb(["meta", "data"], "readwrite", (tx) => {
      tx.objectStore("meta").delete(id);
      tx.objectStore("data").delete(id);
    });
  const clearMaps = () =>
    idb(["meta", "data"], "readwrite", (tx) => {
      tx.objectStore("meta").clear();
      tx.objectStore("data").clear();
    });
  const dateF = (ms) => {
    try {
      return new Intl.DateTimeFormat(lang, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(ms);
    } catch (e) {
      return new Date(ms).toLocaleString();
    }
  };

  let armed = null,
    armT,
    renaming = null;
  function renderSaved() {
    $("savedCount").textContent = num(metas.length);
    const used = metas.reduce((a, m) => a + (m.bytes || 0), 0);
    const html = !db
      ? `<p class="text-mute">${esc(t("noStore"))}</p>`
      : !metas.length
        ? `<p class="text-mute">${esc(t("savedNone"))}</p>`
        : `<ul class="flex flex-col gap-2">${metas.map((m) => `<li class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 rounded-xl border border-line py-1.5 pr-2 pl-1.5 [&.on]:border-hi [&.on]:bg-zone ${m.id === current ? " on" : ""}" data-id="${esc(m.id)}">${renaming === m.id ? `<input class="col-span-full min-h-11 rounded-lg border border-hi bg-bg px-2.5 text-base" value="${esc(m.name)}" data-ren-in aria-label="${esc(t("rename"))}" maxlength="120">` : `<button class="flex flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left hover:bg-zone" type="button" data-open>${m.id === current ? `<span class="text-xs font-semibold text-hi">${esc(t("showing"))}</span>` : ""}<b class="font-head text-lg wrap-anywhere">${esc(m.name)}</b><span class="text-sm text-mute wrap-anywhere">${esc(m.root === "." || !m.root ? t("root") : m.root)} · ${esc(fmt(m.total))} · ${esc(t(m.files === 1 ? "nFile" : "nFiles", { n: num(m.files) }))}${m.marks && m.marks.length ? " · " + esc(t("savedMarks", { n: num(m.marks.length) })) : ""}</span><span class="text-sm text-mute wrap-anywhere">${esc(t("added", { date: dateF(m.added) }))}</span></button><div class="flex gap-1 max-[480px]:flex-col"><button class="ib" type="button" data-ren title="${esc(t("rename"))}" aria-label="${esc(t("rename"))}"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 11.5V13h1.5l7.4-7.4-1.5-1.5L3 11.5zM12.6 4.9l-1.5-1.5 1-1 1.5 1.5-1 1z" fill="currentColor"/></svg></button><button class="ib ${armed === m.id ? " armed" : ""}" type="button" data-del aria-label="${esc(t("del"))}">${armed === m.id ? esc(t("confirmDel")) : '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 2h6v1.5h3V5H2V3.5h3V2zm-1.5 4h9l-.7 8H4.2l-.7-8z" fill="currentColor"/></svg>'}</button></div>`}</li>`).join("")}</ul>
   <div class="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2"><p class="text-sm text-mute">${esc(t("storageUse", { size: fmt(used) }))} · ${esc(t("savedNote"))}</p><button class="pb pb-warn" type="button" data-clear>${esc(armed === "*" ? t("confirmClear") : t("clearAll"))}</button></div>`;
    document
      .querySelectorAll(".savedHost")
      .forEach((h) => (h.innerHTML = html));
    const inp =
      document.querySelector(".sheet[open] [data-ren-in]") ||
      document.querySelector("[data-ren-in]");
    if (inp) {
      inp.focus();
      inp.select();
    }
  }
  function arm(id) {
    armed = id;
    clearTimeout(armT);
    armT = setTimeout(() => {
      armed = null;
      renderSaved();
    }, 3500);
    renderSaved();
  }
  async function refreshSaved() {
    try {
      metas = await listSaved();
    } catch (e) {
      metas = [];
    }
    renderSaved();
  }
  async function finishRename(inp, keep) {
    const m = metas.find((x) => x.id === renaming);
    renaming = null;
    const v = inp.value.trim();
    if (m && keep && v && v !== m.name) {
      m.name = v;
      try {
        await putMeta(m);
      } catch (e) {}
    }
    renderSaved();
  }
  document.addEventListener("click", async (e) => {
    const host = e.target.closest(".savedHost");
    if (!host) return;
    if (e.target.closest("[data-clear]")) {
      if (armed !== "*") {
        arm("*");
        return;
      }
      armed = null;
      try {
        await clearMaps();
      } catch (err) {}
      await refreshSaved();
      return;
    }
    const li = e.target.closest("[data-id]");
    if (!li) return;
    const id = li.dataset.id;
    if (e.target.closest("[data-open]")) {
      if (id !== current) openSaved(id);
      $("sheet").open && $("sheet").close();
      return;
    }
    if (e.target.closest("[data-ren]")) {
      renaming = id;
      renderSaved();
      return;
    }
    if (e.target.closest("[data-del]")) {
      if (armed !== id) {
        arm(id);
        return;
      }
      armed = null;
      try {
        await delMap(id);
      } catch (err) {}
      if (current === id) current = null;
      await refreshSaved();
    }
  });
  document.addEventListener(
    "keydown",
    (e) => {
      const inp = e.target.closest && e.target.closest("[data-ren-in]");
      if (!inp) return;
      if (e.key === "Enter") {
        e.preventDefault();
        finishRename(inp, true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        finishRename(inp, false);
      }
    },
    true,
  );
  document.addEventListener("focusout", (e) => {
    const inp = e.target.closest && e.target.closest("[data-ren-in]");
    if (inp && renaming) finishRename(inp, true);
  });
  $("savedBtn").onclick = () => {
    renderSaved();
    try {
      $("sheet").showModal();
    } catch (e) {
      $("sheet").setAttribute("open", "");
    }
  };
  $("sheetClose").onclick = () => $("sheet").close();
  $("sheet").addEventListener("click", (e) => {
    if (e.target === $("sheet")) $("sheet").close();
  });

  $("home").onclick = goHome;

  /* ---------- "make a map" dialog: how to run tree ---------- */
  const makeDlg = $("makedlg");
  $("makeBtn").onclick = () => {
    try {
      makeDlg.showModal();
    } catch (e) {
      makeDlg.setAttribute("open", "");
    }
  };
  $("makeClose").onclick = $("makeCancel").onclick = () => makeDlg.close();
  makeDlg.addEventListener("click", (e) => {
    if (e.target === makeDlg) makeDlg.close();
  });
  $("makeOpen").onclick = () => {
    makeDlg.close();
    $("file").click();
  };

  /* ---------- highlighted list + CSV export ---------- */
  const sepVal = () =>
    store.get("sep", "") || (lang === "fr" ? ";" : ",");
  function markItems() {
    return [...marks]
      .map((i) => nodes[i])
      .filter(Boolean)
      .sort((a, b) =>
        pathOf(a).localeCompare(pathOf(b), lang, { numeric: true }),
      );
  }
  function renderMarks() {
    const items = markItems(),
      size = items.reduce((a, n) => a + n.s, 0),
      files = items.reduce((a, n) => a + (n.dir ? n.files : 1), 0);
    $("mkbar").hidden = !items.length;
    document.body.classList.toggle("has-marks", items.length > 0);
    $("mkCount").textContent = t(
      items.length === 1 ? "mkOne" : "mkMany",
      { n: num(items.length) },
    );
    $("mkSum").textContent =
      `${fmt(size)} · ${t(files === 1 ? "nFile" : "nFiles", { n: num(files) })}`;
    if ($("mksheet").open) renderMarkList();
  }
  let mkArmed = false,
    mkArmT;
  function renderMarkList() {
    const items = markItems(),
      sep = sepVal();
    $("mkBody").innerHTML = !items.length
      ? `<p class="text-mute">${esc(t("mkNone"))}</p>`
      : `<p class="text-sm text-mute">${esc($("mkCount").textContent)} · ${esc($("mkSum").textContent)}</p>
   <div class="mt-3 mb-3.5 flex flex-wrap items-center gap-2"><label class="flex flex-[1_1_100%] items-center gap-2 text-sm text-mute" for="sepSel">${esc(t("sep"))}<select id="sepSel" class="min-h-11 flex-1 rounded-ctl border border-line bg-zone px-2.5 text-base text-ink"><option value=","${sep === "," ? " selected" : ""}>${esc(t("comma"))}</option><option value=";"${sep === ";" ? " selected" : ""}>${esc(t("semicolon"))}</option></select></label>
   <button class="pb pb-main" type="button" data-export>${esc(t("exportCsv"))}</button><button class="pb pb-warn" type="button" data-mkclear>${esc(t(mkArmed ? "mkConfirm" : "mkClear"))}</button></div>
   <ul class="flex flex-col gap-1">${items.map((n) => `<li class="grid grid-cols-[minmax(0,1fr)_auto] items-center border-b border-line"><button class="row px-1.5 py-2.5" type="button" data-go="${n.i}"><span class="dot" style="background:${colorOf(n)}${n.dir ? ";opacity:.72" : ""}"></span><span><b class="block font-semibold wrap-anywhere">${esc(label(n))}${n.dir ? "/" : ""}</b><small class="block text-xs text-mute wrap-anywhere">${esc(pathOf(n))}</small></span><em class="row-meta">${esc(fmt(n.s))}</em></button><button class="ib" type="button" data-rm="${n.i}" aria-label="${esc(t("remove"))}: ${esc(label(n))}" title="${esc(t("remove"))}"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></li>`).join("")}</ul>`;
  }
  function exportCsv() {
    const items = markItems();
    if (!items.length) return;
    const sep = sepVal(),
      cell = (v) => {
        v = String(v);
        return v.includes(sep) || /["\r\n]|^\s|\s$/.test(v)
          ? '"' + v.replace(/"/g, '""') + '"'
          : v;
      };
    const rows = [
      [
        t("csvPath"),
        t("csvType"),
        t("csvName"),
        t("csvBytes"),
        t("csvSize"),
        t("csvFiles"),
        t("csvCat"),
      ],
      ...items.map((n) => [
        pathOf(n),
        t(n.dir ? "typeFolder" : "typeFile"),
        n.name,
        n.s,
        fmt(n.s),
        n.dir ? n.files : 1,
        cn(n.cat),
      ]),
    ];
    const csv =
      "\ufeff" +
      rows.map((r) => r.map(cell).join(sep)).join("\r\n") +
      "\r\n";
    const m = metas.find((x) => x.id === current),
      d = new Date(),
      p = (x) => String(x).padStart(2, "0");
    const base =
      String(m ? m.name : label(root))
        .replace(/[^\p{L}\p{N}._-]+/gu, "-")
        .replace(/^-+|-+$/g, "") || "disk";
    const name = `${base}-${t("csvFile")}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.csv`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    a.download = name;
    document.body.append(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 2000);
    toast(t("exported", { name }));
  }
  $("mkView").onclick = () => {
    renderMarkList();
    try {
      $("mksheet").showModal();
    } catch (e) {
      $("mksheet").setAttribute("open", "");
    }
  };
  $("mkExport").onclick = exportCsv;
  $("mkClose").onclick = () => $("mksheet").close();
  $("mksheet").addEventListener("click", (e) => {
    if (e.target === $("mksheet")) {
      $("mksheet").close();
      return;
    }
    if (e.target.closest("[data-export]")) {
      exportCsv();
      return;
    }
    if (e.target.closest("[data-mkclear]")) {
      if (!mkArmed) {
        mkArmed = true;
        clearTimeout(mkArmT);
        mkArmT = setTimeout(() => {
          mkArmed = false;
          renderMarkList();
        }, 3500);
        renderMarkList();
        return;
      }
      mkArmed = false;
      marks.clear();
      marksChanged(true);
      return;
    }
    const rm = e.target.closest("[data-rm]");
    if (rm) {
      marks.delete(+rm.dataset.rm);
      marksChanged(true);
      return;
    }
    const go = e.target.closest("[data-go]");
    if (go) {
      $("mksheet").close();
      reveal(nodes[+go.dataset.go]);
      svg.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  });
  $("mksheet").addEventListener("change", (e) => {
    if (e.target.id === "sepSel") store.set("sep", e.target.value);
  });

  /* ---------- opening files ---------- */
  let toastT;
  function toast(title, msg) {
    $("toast").innerHTML = `<b class="block">${esc(title)}</b>${msg ? esc(msg) : ""}`;
    $("toast").classList.add("on");
    clearTimeout(toastT);
    toastT = setTimeout(() => $("toast").classList.remove("on"), 7000);
  }
  $("toast").onclick = () => $("toast").classList.remove("on");
  const busy = (title, sub) => {
    $("busyT").textContent = title || "";
    $("busyS").textContent = sub || "";
    $("busy").classList.toggle("on", !!title);
  };
  const frame = () =>
    new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  function parse(text) {
    let j;
    try {
      j = JSON.parse(text);
    } catch (e) {
      throw new Error(t("notJson"));
    }
    return Array.isArray(j) && Array.isArray(j[0]) ? j : fromTree(j);
  }
  async function openFile(f) {
    if (!f) return;
    busy(t("readingFile", { name: f.name }), fmt(f.size));
    await frame();
    let recs;
    try {
      recs = parse(await f.text());
      busy(t("building"), "");
      await frame();
      build(recs);
    } catch (e) {
      busy();
      toast(t("failH"), e.message);
      return;
    }
    busy();
    const same = metas.find(
      (m) =>
        m.file === f.name && m.total === root.s && m.files === root.files,
    );
    const meta = {
      id: same
        ? same.id
        : "m" +
          Date.now().toString(36) +
          Math.random().toString(36).slice(2, 7),
      name: same ? same.name : f.name.replace(/\.json$/i, ""),
      file: f.name,
      root: root.name,
      total: root.s,
      files: root.files,
      dirs: root.dirs,
      added: same ? same.added : Date.now(),
      opened: Date.now(),
      bytes: 0,
      marks: ((same && same.marks) || []).filter((i) => nodes[i]),
    };
    current = meta.id;
    marks = new Set(meta.marks);
    marksChanged(false);
    if (db) {
      try {
        await saveMap(meta, JSON.stringify(recs));
      } catch (e) {
        toast(t("saveFail", { msg: e.message || e.name }));
      }
    }
    await refreshSaved();
  }
  async function openSaved(id) {
    const m = metas.find((x) => x.id === id);
    if (!m) return;
    busy(t("opening", { name: m.name }), fmt(m.total));
    await frame();
    try {
      const v = await idb("data", "readonly", (tx) =>
        tx.objectStore("data").get(id),
      );
      build(JSON.parse(await unpack(v)));
      current = id;
      m.opened = Date.now();
      marks = new Set((m.marks || []).filter((i) => nodes[i]));
      marksChanged(false);
      putMeta(m).catch(() => {});
      metas.sort((a, b) => b.opened - a.opened);
    } catch (e) {
      toast(t("failH"), e.message);
    }
    busy();
    renderSaved();
  }
  $("file").addEventListener("change", (e) => {
    openFile(e.target.files[0]);
    e.target.value = "";
  });
  let dc = 0;
  addEventListener("dragenter", (e) => {
    if ([...(e.dataTransfer?.types || [])].includes("Files")) {
      dc++;
      $("drop").classList.add("on");
    }
  });
  addEventListener("dragleave", () => {
    if (--dc <= 0) {
      dc = 0;
      $("drop").classList.remove("on");
    }
  });
  addEventListener("dragover", (e) => e.preventDefault());
  addEventListener("drop", (e) => {
    e.preventDefault();
    dc = 0;
    $("drop").classList.remove("on");
    openFile(e.dataTransfer.files[0]);
  });

  async function start() {
    applyStatic();
    renderSaved();
    try {
      db = await openDB();
    } catch (e) {
      db = null;
    }
    // Always start on the welcome hero: saved maps are listed there, most recent first.
    await refreshSaved();
  }
  start();
}
