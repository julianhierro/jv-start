/* Meta pixel 204321034720342 (Jacked Vegans) + the browser half of the Conversions API.
   Same pixel and CAPI endpoint as the 7-day challenge funnel (challenge.jackedvegans.com/api/capi).
   - PageView on every page.
   - window.jvTrack(event, params): fires the pixel AND sends the same event (same event id) to CAPI,
     so Meta counts it once but still gets the server copy when the pixel is blocked.
   Off on localhost, with ?jvtest=1 / ?edit=1 / ?view=preview, and inside frames (Control Center). */
(function () {
  var ID = '204321034720342', CAPI = 'https://challenge.jackedvegans.com/api/capi';
  var q = new URLSearchParams(location.search);
  var off = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) || q.get('jvtest') === '1' || q.get('edit') === '1' ||
    q.get('view') === 'preview' || window.top !== window.self;

  function getCookie(n) { var m = document.cookie.match('(?:^|; )' + n + '=([^;]*)'); return m ? decodeURIComponent(m[1]) : ''; }
  function setCookie(n, v, days) { document.cookie = n + '=' + encodeURIComponent(v) + '; max-age=' + (days * 86400) + '; path=/; SameSite=Lax; secure'; }
  function uuid() { try { return crypto.randomUUID(); } catch (x) { return Date.now().toString(36) + Math.random().toString(36).slice(2, 12); } }

  window.jvTrack = function () { return ''; };
  if (off) return;

  var fbclid = q.get('fbclid');
  if (fbclid && getCookie('_fbc').split('.').pop() !== fbclid) setCookie('_fbc', 'fb.1.' + Date.now() + '.' + fbclid, 90);
  if (!getCookie('_jv_xid')) setCookie('_jv_xid', uuid(), 365);

  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
  fbq('init', ID, { external_id: getCookie('_jv_xid') });
  fbq('track', 'PageView');

  window.jvTrack = function (event, params) {
    var eventId = event.toLowerCase() + '_' + uuid();
    params = params || {};
    try { fbq('track', event, params, { eventID: eventId }); } catch (x) {}
    /* text/plain + sendBeacon: no CORS preflight, and it survives the redirect to the thank-you page */
    var body = JSON.stringify({ event: event, eventId: eventId, sourceUrl: location.href, value: params.value || 0,
      fbp: getCookie('_fbp'), fbc: getCookie('_fbc'), xid: getCookie('_jv_xid') });
    try {
      var blob = new Blob([body], { type: 'text/plain' });
      if (!(navigator.sendBeacon && navigator.sendBeacon(CAPI, blob)))
        fetch(CAPI, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: body, keepalive: true }).catch(function () {});
    } catch (x) {}
    return eventId;
  };
})();
