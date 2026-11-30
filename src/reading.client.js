/* 「在读」 reading page renderer — https://github.com/happyokay/readwise-reading-page
 * Usage: <div id="rw-reading" data-src="https://<your-worker>/reading.json"></div>
 *        <script src="https://<your-worker>/reading.js" defer></script>
 * If data-src is omitted, reading.json next to this script is used.
 * Colors: override --rw-accent / --rw-gold (see README). */
(() => {
  const root = document.getElementById("rw-reading");
  if (!root || root.dataset.ready) return;
  root.dataset.ready = "1";
  const me = document.currentScript && document.currentScript.src;
  const SRC = root.dataset.src || (me ? new URL("reading.json", me).href : "reading.json");
  let TZ = root.dataset.tz || "Asia/Shanghai"; // replaced by payload.timezone once data arrives

  const CSS = `
#rw-reading{--rw-accent:var(--rw-brand,var(--link-color,#59256a));--rw-gold:var(--rw-brand-2,#c5a56e);--rw-line:var(--line-color,rgba(89,37,106,.16));--rw-soft:var(--soft-fill,rgba(197,165,110,.13));--rw-muted:var(--muted-color,#636363);margin:1.25rem 0 2rem}
#rw-reading *{box-sizing:border-box}
#rw-reading .rw-sec{margin:2.4rem 0 0}
#rw-reading .rw-sec:first-child{margin-top:.5rem}
#rw-reading .rw-h{display:flex;align-items:baseline;justify-content:space-between;gap:.75rem;margin:0 0 .9rem;padding-bottom:.45rem;border-bottom:1px solid var(--rw-line)}
#rw-reading .rw-h h3{margin:0;font-size:1.05em;letter-spacing:.02em}
#rw-reading .rw-h small{color:var(--rw-muted);font-size:.8em;white-space:nowrap}
#rw-reading .rw-muted{color:var(--rw-muted)}
#rw-reading .rw-empty{padding:1.1rem 1rem;border:1px dashed var(--rw-line);border-radius:var(--radius,10px);color:var(--rw-muted);font-size:.92em;text-align:center}
/* cover */
#rw-reading .rw-cover{position:relative;flex:none;width:96px;aspect-ratio:2/3;border-radius:6px;overflow:hidden;background:linear-gradient(150deg,#59256a 0%,#3d1849 62%,#2a0f33 100%);box-shadow:0 1px 2px rgba(0,0,0,.12),0 8px 22px -10px rgba(89,37,106,.55)}
html[data-theme="dark"] #rw-reading .rw-cover{box-shadow:0 0 0 1px rgba(197,165,110,.18),0 10px 24px -12px rgba(0,0,0,.8)}
#rw-reading .rw-cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;margin:0;border-radius:0;display:block}
#rw-reading .rw-cover.has-img .rw-ct{opacity:0}
#rw-reading .rw-cover .rw-ct{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:.65rem .55rem .55rem;color:#f3e6cf;font-size:.8rem;line-height:1.35;font-weight:600;letter-spacing:.03em;overflow:hidden}
#rw-reading .rw-cover .rw-ct::before{content:"";position:absolute;left:.5rem;right:.5rem;top:.42rem;height:1px;background:var(--rw-gold);opacity:.7}
#rw-reading .rw-cover .rw-ct span{display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden;margin-top:.2rem}
#rw-reading .rw-cover .rw-ct i{font-style:normal;font-weight:400;font-size:.62rem;opacity:.7;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
#rw-reading .rw-cover.sm{width:42px;border-radius:4px}
#rw-reading .rw-cover.sm .rw-ct{padding:0;align-items:center;justify-content:center;font-size:1.05rem;font-weight:600;color:#e9d6b0}
#rw-reading .rw-cover.sm .rw-ct::before,#rw-reading .rw-cover.sm .rw-ct i{display:none}
/* current */
#rw-reading .rw-now{display:flex;gap:1.15rem;align-items:flex-start;padding:1.1rem;border-radius:calc(var(--radius,10px) + 4px);background:var(--rw-soft);border:1px solid var(--rw-line)}
#rw-reading .rw-now .rw-body{min-width:0;flex:1}
#rw-reading .rw-now .rw-t{margin:0;font-size:1.15em;font-weight:700;line-height:1.4;color:var(--heading-color,#59256a)}
#rw-reading .rw-now .rw-a{margin:.15rem 0 0;color:var(--rw-muted);font-size:.9em}
#rw-reading .rw-bar{position:relative;height:6px;border-radius:99px;background:color-mix(in srgb,var(--rw-accent) 14%,transparent);overflow:hidden}
#rw-reading .rw-bar>b{position:absolute;inset:0 auto 0 0;border-radius:inherit;background:linear-gradient(90deg,var(--rw-accent),color-mix(in srgb,var(--rw-accent) 55%,var(--rw-gold)))}
#rw-reading .rw-prog{margin:.9rem 0 .2rem;display:flex;align-items:center;gap:.6rem}
#rw-reading .rw-prog .rw-bar{flex:1;height:8px}
#rw-reading .rw-prog strong{font-variant-numeric:tabular-nums;font-size:.95em;color:var(--rw-accent);min-width:3.2em;text-align:right}
#rw-reading .rw-meta{display:flex;flex-wrap:wrap;gap:.2rem 1.1rem;margin:.55rem 0 0;padding:0;list-style:none;font-size:.82em;color:var(--rw-muted)}
#rw-reading .rw-meta li{margin:0;padding:0}
#rw-reading .rw-meta b{font-weight:500;color:var(--text-color,inherit)}
#rw-reading .rw-also{margin:.7rem 0 0;font-size:.8em;color:var(--rw-muted)}
/* heatmap */
#rw-reading .rw-cal{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;width:100%}
#rw-reading .rw-wd{font-size:.7em;color:var(--rw-muted);text-align:center;padding-bottom:2px}
#rw-reading .rw-d{position:relative;aspect-ratio:1;border-radius:6px;background:color-mix(in srgb,var(--rw-accent) 7%,transparent);display:flex;align-items:flex-start;justify-content:flex-start;padding:5px 6px;font-size:.75em;line-height:1;color:var(--rw-muted);font-variant-numeric:tabular-nums;cursor:default;border:0;font-family:inherit;transition:transform .12s ease}
#rw-reading .rw-d.l1{background:color-mix(in srgb,var(--rw-accent) 26%,transparent);color:var(--text-color)}
#rw-reading .rw-d.l2{background:color-mix(in srgb,var(--rw-accent) 48%,transparent);color:var(--text-color)}
#rw-reading .rw-d.l3{background:color-mix(in srgb,var(--rw-accent) 72%,transparent);color:var(--background-color,#fff)}
#rw-reading .rw-d.l4{background:var(--rw-accent);color:var(--background-color,#fff)}
#rw-reading .rw-d.fut{background:transparent;outline:1px dashed var(--rw-line);outline-offset:-1px;opacity:.6}
#rw-reading .rw-d.today{box-shadow:0 0 0 2px var(--rw-gold)}
#rw-reading .rw-d.pad{visibility:hidden}
#rw-reading button.rw-d:hover,#rw-reading button.rw-d:focus-visible{transform:scale(1.08);outline:none}
#rw-reading .rw-legend{display:flex;align-items:center;gap:4px;font-size:.72em;color:var(--rw-muted);margin-top:.7rem}
#rw-reading .rw-legend i{width:11px;height:11px;border-radius:3px;display:inline-block;background:color-mix(in srgb,var(--rw-accent) 7%,transparent)}
#rw-reading .rw-legend i.l1{background:color-mix(in srgb,var(--rw-accent) 26%,transparent)}
#rw-reading .rw-legend i.l2{background:color-mix(in srgb,var(--rw-accent) 48%,transparent)}
#rw-reading .rw-legend i.l3{background:color-mix(in srgb,var(--rw-accent) 72%,transparent)}
#rw-reading .rw-legend i.l4{background:var(--rw-accent)}
#rw-reading .rw-sum{margin:0 0 .9rem;font-size:.95em}
#rw-reading .rw-sum b{color:var(--rw-accent);font-variant-numeric:tabular-nums}
#rw-reading .rw-tip{min-height:1.6em;margin:.55rem 0 0;font-size:.82em;color:var(--rw-muted)}
/* recent */
#rw-reading .rw-list{list-style:none;margin:0;padding:0}
#rw-reading .rw-list li{display:flex;gap:.85rem;align-items:center;margin:0;padding:.7rem 0;border-bottom:1px solid var(--rw-line)}
#rw-reading .rw-list li:last-child{border-bottom:0}
#rw-reading .rw-list .rw-body{flex:1;min-width:0}
#rw-reading .rw-list .rw-t{font-weight:600;font-size:.95em;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rw-reading .rw-list .rw-a{font-size:.8em;color:var(--rw-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rw-reading .rw-side{flex:none;width:7.2rem;text-align:right;font-size:.78em;color:var(--rw-muted)}
#rw-reading .rw-pill{display:inline-block;padding:.05rem .5rem;border-radius:99px;font-size:.92em;line-height:1.6;background:color-mix(in srgb,var(--rw-accent) 12%,transparent);color:var(--rw-accent);margin-bottom:.3rem}
#rw-reading .rw-pill.done{background:color-mix(in srgb,var(--rw-gold) 22%,transparent);color:color-mix(in srgb,var(--rw-gold) 60%,var(--text-color))}
#rw-reading .rw-side .rw-bar{height:4px;margin-top:.15rem}
/* year */
#rw-reading .rw-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:.6rem}
#rw-reading .rw-stat{padding:.85rem .8rem .75rem;border-radius:var(--radius,10px);border:1px solid var(--rw-line);background:var(--rw-soft)}
#rw-reading .rw-stat b{display:block;font-size:1.55em;line-height:1.15;font-weight:700;color:var(--rw-accent);font-variant-numeric:tabular-nums;letter-spacing:-.01em}
#rw-reading .rw-stat b small{font-size:.5em;font-weight:500;margin-left:.15em;color:var(--rw-muted)}
#rw-reading .rw-stat span{display:block;margin-top:.3rem;font-size:.78em;color:var(--rw-muted)}
/* latest note */
#rw-reading .rw-note-card{display:flex;gap:1.2rem;align-items:flex-start}
#rw-reading .rw-note-card .rw-body{min-width:0;flex:1}
#rw-reading .rw-note-card blockquote{margin:0}
#rw-reading .rw-note-card blockquote p + p{margin-top:.7em}
#rw-reading .rw-cite{margin:.65rem 0 0;font-size:.85em;color:var(--rw-muted)}
#rw-reading .rw-cite b{color:var(--text-color,inherit);font-weight:600}
#rw-reading .rw-annote{margin:.45rem 0 0;font-size:.85em;color:var(--rw-muted);font-style:italic}
#rw-reading .rw-foot{margin-top:2rem;font-size:.75em;color:var(--rw-muted);text-align:center}
#rw-reading .rw-foot a{color:inherit}
#rw-reading .rw-skel{height:9rem;border-radius:14px;background:var(--rw-soft);animation:rwp 1.4s ease-in-out infinite}
@keyframes rwp{50%{opacity:.5}}
@media (max-width:520px){
 #rw-reading .rw-now{padding:.9rem;gap:.9rem}
 #rw-reading .rw-cover{width:80px}
 #rw-reading .rw-now .rw-t{font-size:1.05em}
 #rw-reading .rw-stats{grid-template-columns:repeat(2,1fr)}
 #rw-reading .rw-side{width:5.6rem}
 #rw-reading .rw-cal{gap:5px}
 #rw-reading .rw-note-card{flex-direction:column;align-items:flex-start;gap:.9rem}
}`;
  if (!document.getElementById("rw-style")) {
    const st = document.createElement("style"); st.id = "rw-style"; st.textContent = CSS; document.head.appendChild(st);
  }

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtParts = (iso, opt) => new Intl.DateTimeFormat("zh-CN", { timeZone: TZ, ...opt }).format(new Date(iso));
  const dayKey = iso => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  const md = iso => { const [, m, d] = dayKey(iso).split("-"); return `${+m}月${+d}日`; };
  const ymdCN = iso => { const [y, m, d] = dayKey(iso).split("-"); return `${y}年${+m}月${+d}日`; };
  const hm = iso => fmtParts(iso, { hour: "2-digit", minute: "2-digit", hour12: false });
  const pct = p => p == null ? null : Math.round(p * 100);
  const dur = sec => {
    const m = Math.round((sec || 0) / 60);
    if (m < 60) return `${m} 分钟`;
    const h = Math.floor(m / 60), r = m % 60;
    return r ? `${h} 小时 ${r} 分` : `${h} 小时`;
  };
  const rel = iso => {
    if (!iso) return "—";
    const k = dayKey(iso), today = dayKey(new Date().toISOString());
    const diff = Math.round((Date.parse(today) - Date.parse(k)) / 864e5);
    if (diff <= 0) return `今天 ${hm(iso)}`;
    if (diff === 1) return `昨天 ${hm(iso)}`;
    if (diff < 7) return `${diff} 天前`;
    return md(iso);
  };
  const cover = (b, sm) => {
    const ct = sm ? `<div class="rw-ct">${esc([...(b.title || "书")][0])}</div>` : `<div class="rw-ct"><span>${esc(b.title)}</span><i>${esc(b.author)}</i></div>`;
    const img = b.cover ? `<img src="${esc(b.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer" onload="this.parentNode.classList.add('has-img')" onerror="this.remove()">` : "";
    return `<div class="rw-cover${sm ? " sm" : ""}" aria-hidden="true">${ct}${img}</div>`;
  };
  const bar = p => `<div class="rw-bar"><b style="width:${Math.max(2, pct(p) || 0)}%"></b></div>`;
  const head = (t, s) => `<div class="rw-h"><h3>${t}</h3>${s ? `<small>${s}</small>` : ""}</div>`;

  function secNow(d) {
    const b = d.current;
    if (!b) return `<section class="rw-sec">${head("正在读")}<div class="rw-empty">这会儿没有在读的书，正在挑下一本。</div></section>`;
    const p = pct(b.progress);
    const meta = [
      b.started_at ? `<li>开始于 <b>${ymdCN(b.started_at)}</b></li>` : "",
      b.last_read_at ? `<li>最近一次 <b>${rel(b.last_read_at)}</b></li>` : "",
    ].join("");
    const others = (d.current_others || []).length
      ? `<p class="rw-also">同时在读：${d.current_others.map(o => `${esc(o.title)}${o.progress ? `（${pct(o.progress)}%）` : ""}`).join("、")}</p>` : "";
    const t = b.url ? `<a href="${esc(b.url)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">${esc(b.title)}</a>` : esc(b.title);
    return `<section class="rw-sec">${head("正在读", d.current_count > 1 ? `共 ${d.current_count} 本在读` : "")}
<div class="rw-now">${cover(b)}<div class="rw-body"><p class="rw-t" title="${esc(b.full_title)}">${t}</p>${b.author ? `<p class="rw-a">${esc(b.author)}</p>` : ""}
${p != null ? `<div class="rw-prog">${bar(b.progress)}<strong>${p}%</strong></div>` : ""}<ul class="rw-meta">${meta}</ul>${others}</div></div></section>`;
  }

  function secHeat(d) {
    const [Y, M] = d.month.split("-").map(Number);
    const n = new Date(Date.UTC(Y, M, 0)).getUTCDate();
    const byDate = Object.fromEntries((d.month_days || []).map(x => [x.date, x]));
    const first = (new Date(Date.UTC(Y, M - 1, 1)).getUTCDay() + 6) % 7; // Monday first
    const lvl = s => { const m = s / 60; return m <= 0 ? 0 : m < 15 ? 1 : m < 30 ? 2 : m < 60 ? 3 : 4; };
    let cells = ["一", "二", "三", "四", "五", "六", "日"].map(w => `<div class="rw-wd">${w}</div>`).join("");
    for (let i = 0; i < first; i++) cells += `<div class="rw-d pad"></div>`;
    for (let i = 1; i <= n; i++) {
      const key = `${d.month}-${String(i).padStart(2, "0")}`;
      const x = byDate[key];
      const fut = key > d.today_live;
      const s = x ? x.seconds : 0;
      const label = fut ? "" : s > 0 ? `${M}月${i}日 · ${dur(s)}${x.books?.length ? " · " + x.books.join("、") : ""}` : `${M}月${i}日 · 没有读`;
      const cls = `rw-d l${lvl(s)}${fut ? " fut" : ""}${key === d.today_live ? " today" : ""}`;
      cells += fut ? `<div class="${cls}">${i}</div>` : `<button type="button" class="${cls}" title="${esc(label)}" data-tip="${esc(label)}">${i}</button>`;
    }
    const days = d.month_reading_days, tot = Math.round(d.month_total_seconds / 60);
    const sum = days
      ? `本月读了 <b>${days}</b> 天，共 <b>${Math.floor(tot / 60)}</b> 小时 <b>${tot % 60}</b> 分`
      : `本月还没有阅读记录，第一格等着被点亮。`;
    return `<section class="rw-sec">${head("本月热度图", `${Y} 年 ${M} 月`)}<p class="rw-sum">${sum}</p>
<div class="rw-cal">${cells}</div>
<div class="rw-legend"><span>少</span><i></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>多</span><span style="margin-left:.6rem">点格子看当天读了什么</span></div>
<p class="rw-tip" aria-live="polite"></p></section>`;
  }

  function secRecent(d) {
    const list = d.recent || [];
    if (!list.length) return `<section class="rw-sec">${head("最近五本")}<div class="rw-empty">还没有最近读过的书。</div></section>`;
    const li = list.map(b => {
      const done = b.status === "finished";
      const side = done
        ? `<span class="rw-pill done">读完</span><div>${b.finished_at ? md(b.finished_at) : "已读完"}</div>`
        : `<span class="rw-pill">在读 ${pct(b.progress) ?? 0}%</span>${bar(b.progress || 0)}`;
      return `<li>${cover(b, true)}<div class="rw-body"><div class="rw-t" title="${esc(b.full_title)}">${esc(b.title)}</div><div class="rw-a">${esc(b.author || "佚名")}${b.last_read_at ? ` · ${rel(b.last_read_at)}` : ""}</div></div><div class="rw-side">${side}</div></li>`;
    }).join("");
    return `<section class="rw-sec">${head("最近五本", "在读和刚读完")}<ul class="rw-list">${li}</ul></section>`;
  }

function secNote(d) {
    const n = d.latest_note;
    if (!n || !n.text) return `<section class="rw-sec">${head("最近的笔记")}<div class="rw-empty">还没有来自书里的高亮。</div></section>`;
    const paras = n.text.split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => `<p>${esc(s)}</p>`).join("");
    const cite = n.author ? `出自《${esc(n.title)}》 · ${esc(n.author)}` : `出自《${esc(n.title)}》`;
    const annote = n.note ? `<p class="rw-annote">${esc(n.note)}</p>` : "";
    return `<section class="rw-sec">${head("最近的笔记")}
<div class="rw-note-card">${cover(n)}<div class="rw-body"><blockquote>${paras}</blockquote><p class="rw-cite">${cite}</p>${annote}</div></div></section>`;
  }

  function secYear(d) {
    const y = d.year_stats || {};
    const mins = Math.round((y.total_seconds || 0) / 60);
    const time = mins >= 60 ? `${(mins / 60).toFixed(mins >= 600 ? 0 : 1)}<small>小时</small>` : `${mins}<small>分钟</small>`;
    const stat = (v, l) => `<div class="rw-stat"><b>${v}</b><span>${l}</span></div>`;
    return `<section class="rw-sec">${head(`${d.year} 年度小结`, y.goal ? `目标 ${y.goal} 本` : "")}<div class="rw-stats">
${stat(`${y.books_finished || 0}<small>本</small>`, "读完")}${stat(time, "总时长")}${stat(`${y.reading_days || 0}<small>天</small>`, "阅读天数")}${stat(`${y.longest_streak || 0}<small>天</small>`, "最长连续")}
</div></section>`;
  }

  function render(d) {
    if (d.timezone) TZ = d.timezone;
    d.today_live = dayKey(new Date().toISOString());
    if (d.today_live.slice(0, 7) !== d.month) d.today_live = d.today; // data from an earlier month: keep its own calendar
    const upd = d.generated_at ? `${md(d.generated_at)} ${hm(d.generated_at)}` : "";
    root.innerHTML = secNow(d) + secHeat(d) + secRecent(d) + secYear(d) + secNote(d) +
      `<p class="rw-foot">数据来自 <a href="https://readwise.io/books" target="_blank" rel="noopener">Readwise Books</a>，每天自动更新${upd ? ` · 更新于 ${upd}` : ""}</p>`;
    const tip = root.querySelector(".rw-tip");
    root.querySelectorAll("button.rw-d").forEach(btn => {
      const show = () => { tip.textContent = btn.dataset.tip; };
      btn.addEventListener("mouseenter", show); btn.addEventListener("focus", show); btn.addEventListener("click", show);
    });
  }

  if (window.__RW_DATA) { render(window.__RW_DATA); return; }
  root.innerHTML = `<div class="rw-skel"></div>`;
  fetch(SRC, { mode: "cors" }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(render)
    .catch(() => { root.innerHTML = `<div class="rw-empty">阅读数据暂时没加载出来，稍后再来看看。</div>`; });
})();
