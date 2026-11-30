// Shared: loads the weekly calls from Supabase and converts them to the viewer's time zone.
window.JVCalls = (function () {
  const SB = 'https://nmxrdxkwfuxomytthmfj.supabase.co';
  const KEY = 'sb_publishable_CDNDlIfhZvDy7DRrT-qHIw_EoCD6TNS';
  const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };

  async function load() {
    const r = await fetch(SB + '/rest/v1/jv_calls?select=*&order=weekday,start_time', { headers: H });
    if (!r.ok) throw new Error('load failed');
    return r.json();
  }
  async function save(passcode, calls) {
    const r = await fetch(SB + '/rest/v1/rpc/jv_calls_save', {
      method: 'POST', headers: H, body: JSON.stringify({ p_key: passcode, p_calls: calls })
    });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || 'save failed');
    return r.json();
  }

  // offset (minutes) of an IANA zone at a given instant
  function tzOffset(tz, date) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).formatToParts(date).map(x => [x.type, x.value]));
    const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    return (asUTC - date.getTime()) / 60000;
  }
  // wall-clock time in tz -> real Date
  function zoned(tz, y, mo, d, h, mi) {
    let t = Date.UTC(y, mo, d, h, mi);
    t -= tzOffset(tz, new Date(t)) * 60000;
    t = Date.UTC(y, mo, d, h, mi) - tzOffset(tz, new Date(t)) * 60000; // second pass for DST edges
    return new Date(t);
  }
  // next start/end of a weekly call (end not yet passed)
  function next(call, now = new Date()) {
    const tz = call.tz || 'America/Cancun';
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short'
    }).formatToParts(now).map(x => [x.type, x.value]));
    const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
    const [sh, sm] = call.start_time.split(':').map(Number);
    const [eh, em] = call.end_time.split(':').map(Number);
    for (let add = (call.weekday - wd + 7) % 7; ; add += 7) {
      const s = zoned(tz, +p.year, +p.month - 1, +p.day + add, sh, sm);
      let e = zoned(tz, +p.year, +p.month - 1, +p.day + add, eh, em);
      if (e <= s) e = new Date(e.getTime() + 864e5);
      if (e > now) return { start: s, end: e };
    }
  }

  // short zone name in the viewer's zone, e.g. EST / CST / PST (falls back to GMT+1 etc.)
  function tzAbbr(date, tz) {
    const o = { timeZoneName: 'short' }; if (tz) o.timeZone = tz;
    return new Intl.DateTimeFormat('en-US', o).formatToParts(date).find(p => p.type === 'timeZoneName').value;
  }

  async function render(el, noteEl) {
    const fmtT = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
    const fmtD = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
    const fmtN = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    try {
      const calls = await load();
      const rows = calls.map(c => ({ c, ...next(c) }));
      // order by the weekday in the viewer's zone
      rows.sort((a, b) => (a.start.getDay() - b.start.getDay()) || (a.start.getHours() * 60 + a.start.getMinutes()) - (b.start.getHours() * 60 + b.start.getMinutes()));
      const now = new Date();
      el.innerHTML = rows.map(({ c, start, end }) => {
        const live = start <= now && now < end;
        return `<div class="call${live ? ' live' : ''}"><div class="day">${fmtD.format(start)}s</div>
          <div class="info"><div class="name">${esc(c.name)}</div>
          <div class="time">${fmtT.format(start)} – ${fmtT.format(end)} <span class="tz">${tzAbbr(start)}</span></div>
          <div class="next">${live ? 'Happening now' : 'Next: ' + fmtN.format(start)}</div></div>
          <a class="join" href="${esc(c.join_url)}" target="_blank" rel="noopener">Join</a></div>`;
      }).join('');
      if (noteEl) noteEl.textContent = 'Times shown in your time zone: ' + tzAbbr(new Date()) + ' (' + Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ') + ').';
    } catch (e) {
      el.innerHTML = '<p>Could not load the schedule. Please refresh the page.</p>';
    }
  }
  return { load, save, next, render, tzAbbr };
})();
