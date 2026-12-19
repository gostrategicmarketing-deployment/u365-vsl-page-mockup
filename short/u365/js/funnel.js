function ready(fn){ if (document.readyState !== 'loading') fn(); else document.addEventListener('DOMContentLoaded', fn); }
var U365 = {
  CALENDAR_ID: '',
  CALENDAR_URL: '',
  PROTOCOL_URL: 'https://unstoppable365.com/protocol',
  // HighLevel Inbound Webhook for men who finish the contact step (the "qualified, not
  // booked" follow-up). Live trigger: workflow "U365 | VSL Funnel | Qualified not booked: Intake + first 48h". Empty = nothing is
  // sent and the page works exactly as before.
  LEAD_WEBHOOK_URL: ''
};

// Labels the man saw on the optional question, so {want} merges the same as lead-form leads.
var CHANGE_LABELS = {
  energy: 'More energy through the whole day',
  focus: 'Sharper focus at work',
  body: 'More strength for the work',
  home: 'Being more present at home',
  discipline: 'Consistency and discipline',
  skipped: 'Not sure yet'
};

// Hand the contact step to HighLevel the moment it is submitted, before the calendar.
// Fire and forget: a failed post never stops him from picking a time. Sent once per
// set of details, so going back and re-submitting the same details sends nothing new.
function postLead(a){
  var url = U365.LEAD_WEBHOOK_URL;
  if (!url || !a.email || !a.phone) return;
  var sig = [a.first, a.email, a.phone, a.sms ? 1 : 0, a.change || ''].join('|');
  if (sget('u365_lead_sent') === sig) return;
  var attr = sget('u365_attr') || {};
  var body = {
    source: 'U365 VSL page',
    first_name: a.first,
    email: a.email,
    phone: a.phone,
    text_consent: a.sms ? 'Yes' : '',
    trades_owner: a.owner === 'yes' ? 'Yes' : '',
    revenue_1m_plus: a.revenue === 'yes' ? 'Yes' : '',
    most_wants_to_change: CHANGE_LABELS[a.change] || 'Not sure yet',
    utm_source: attr.utm_source || '', utm_medium: attr.utm_medium || '', utm_campaign: attr.utm_campaign || '',
    utm_content: attr.utm_content || '', utm_term: attr.utm_term || '', fbclid: attr.fbclid || '',
    page_url: location.href.split('#')[0],
    submitted_at: new Date().toISOString()
  };
  try {
    fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body), keepalive: true})
      .then(function(r){ if (r.ok) sset('u365_lead_sent', sig); })
      .catch(function(){});
  } catch(e){}
}

function sget(k){ try { return JSON.parse(sessionStorage.getItem(k)); } catch(e){ return null; } }
function sset(k,v){ try { sessionStorage.setItem(k, JSON.stringify(v)); } catch(e){} }

// ---- Embedded in a GoHighLevel funnel step ----------------------------------
// The GHL step holds this page in an iframe plus a small host script (see ghl-embed/).
// The host tells us where the iframe sits in its window (u365:view); we send back our
// height (u365:height) so the iframe grows to fit and never shows its own scrollbar, and
// ask the host to scroll (u365:scroll) because scrolling inside a full-height frame does
// nothing. Without the host script (direct visit, AI Studio preview) nothing here changes.
var EMBED = (function(){ try { return window.self !== window.top; } catch(e){ return true; } })();
var HOST = null;   // {top, vh}: iframe top relative to the host viewport, host viewport height
function toHost(msg){ if (EMBED) try { window.parent.postMessage(msg, '*'); } catch(e){} }
function viewport(){
  return HOST ? {top: Math.max(0, -HOST.top), h: HOST.vh} : {top: window.scrollY, h: window.innerHeight};
}
function docTop(el){ return el.getBoundingClientRect().top + window.scrollY; }
function scrollToEl(el){
  if (HOST) toHost({type:'u365:scroll', y: Math.max(0, docTop(el) - 16)});
  else el.scrollIntoView({block:'start'});
}
function sendHeight(){
  if (!EMBED) return;
  toHost({type:'u365:height', h: Math.ceil(document.body.getBoundingClientRect().bottom + window.scrollY)});
}
var onHostView = [];
if (EMBED){
  window.addEventListener('message', function(e){
    var d = e.data;
    if (e.source !== window.parent || !d || d.type !== 'u365:view') return;
    if (!HOST) document.documentElement.classList.add('u365-hosted');
    HOST = {top: +d.top || 0, vh: +d.vh || window.innerHeight};
    onHostView.forEach(function(fn){ fn(); });
  });
  ready(function(){
    toHost({type:'u365:ready'});
    sendHeight();
    if (window.ResizeObserver) new ResizeObserver(sendHeight).observe(document.body);
    window.addEventListener('load', sendHeight);
    // In-page jumps (#apply): the host has to do the scrolling.
    document.addEventListener('click', function(e){
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a || !HOST) return;
      var t = document.getElementById(a.getAttribute('href').slice(1));
      if (t){ e.preventDefault(); scrollToEl(t); }
    });
  });
}
// Every link that leaves the page opens in the whole tab, never inside the frame.
// Links that already open a new tab (target="_blank") keep doing that.
ready(function(){
  document.querySelectorAll('a[href]').forEach(function(a){
    var h = a.getAttribute('href') || '';
    if (/^https?:\/\//i.test(h) && !a.target) a.target = '_top';
  });
});

(function(){
  var keys = ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','fbclid'];
  var p = new URLSearchParams(location.search), got = sget('u365_attr') || {};
  keys.forEach(function(k){ if (p.get(k)) got[k] = p.get(k); });
  sset('u365_attr', got);
  ready(function(){
    var qs = new URLSearchParams(got).toString();
    if (!qs) return;
    document.querySelectorAll('a[data-carry]').forEach(function(a){
      a.href += (a.href.indexOf('?') > -1 ? '&' : '?') + qs;
    });
  });
})();

ready(function(){
  var s = document.querySelector('.sticky'), anchor = document.getElementById('apply');
  if (!s || !anchor) return;
  function check(){
    var vp = viewport(), top = docTop(anchor) - vp.top, bottom = top + anchor.offsetHeight;
    s.classList.toggle('show', bottom < 0 || top > vp.h);
    // Embedded: the frame is as tall as the page, so pin the bar to the bottom of what the visitor sees.
    if (HOST){ s.style.position = 'absolute'; s.style.bottom = 'auto'; s.style.top = (vp.top + vp.h - s.offsetHeight) + 'px'; }
  }
  addEventListener('scroll', check, {passive:true}); onHostView.push(check); check();
});

function etDate(y, m, d, h){
  var guess = Date.UTC(y, m, d, h + 5);
  for (var i = 0; i < 2; i++){
    var parts = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hour12:false,day:'numeric'}).formatToParts(new Date(guess));
    var hh = +parts.find(function(x){return x.type==='hour';}).value % 24;
    var dd = +parts.find(function(x){return x.type==='day';}).value;
    var diff = (h - hh) + (dd !== d ? (dd > d ? -24 : 24) : 0);
    if (!diff) break;
    guess += diff * 3600e3;
  }
  return new Date(guess);
}
function localHour(dt){ return dt.getHours() + dt.getMinutes()/60; }
function tzName(){ try { return Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g,' '); } catch(e){ return 'your time zone'; } }
function fmtTime(dt){ return dt.toLocaleTimeString([], {hour:'numeric', minute:'2-digit'}); }
function fmtDay(dt){ return dt.toLocaleDateString([], {weekday:'long', month:'long', day:'numeric'}); }

function startApply(){
  var root = document.getElementById('apply'); if (!root) return;
  var steps = [].slice.call(root.querySelectorAll('.step:not([data-offflow])'));
  var notYetStep = root.querySelector('.step[data-step="notyet"]');
  var bar = root.querySelector('.progress i');
  var answers = sget('u365_app') || {};
  var idx = 0;
  var NOT_YET = {
    owner: 'Mindset, Fitness and Performance is built for men who own a trades or home-service business. If that’s you down the road, come back. Until then, here’s a better place to start.',
    revenue: 'Mindset, Fitness and Performance is built for owners running seven-figure companies. That’s not a judgment, it’s who the program was designed around. Here’s a better place to start today.'
  };

  function bringIntoView(){ var vp = viewport(), t = docTop(root) - vp.top; if (t < 0 || t > vp.h * 0.4) scrollToEl(root); }
  function show(i, scroll){
    idx = i;
    if (notYetStep) notYetStep.classList.remove('on');
    bar.parentNode.style.visibility = '';
    steps.forEach(function(s,j){ s.classList.toggle('on', j === i); });
    bar.style.width = Math.round((i + 1) / steps.length * 100) + '%';
    var labels = {owner:'Step 1 of 5', revenue:'Step 2 of 5', change:'Optional question', contact:'Step 3 of 5', calendar:'Step 5 of 5'};
    var sc = root.querySelector('.stepcount'); if (sc) sc.textContent = labels[steps[i].dataset.step] || '';
    if (scroll){
      bringIntoView();
      var q = steps[i].querySelector('.q'); if (q){ q.setAttribute('tabindex','-1'); q.focus({preventScroll:true}); }
    }
    if (steps[i].dataset.step === 'calendar') buildCalendar();
    if (steps[i].dataset.step === 'contact') contactPart(1);
  }
  // Contact details on two screens (Phil 2026-12-18): first name + email, then mobile and consent.
  var cpart = 1;
  function contactPart(n){
    cpart = n;
    root.querySelector('[data-cpart="1"]').hidden = n !== 1;
    root.querySelector('[data-cpart="2"]').hidden = n !== 2;
    var q = root.querySelector('[data-cq]'); if (q) q.textContent = n === 1 ? 'Almost done. Where should we send your call details?' : 'Last step. Your mobile.';
    var sc = root.querySelector('.stepcount'); if (sc) sc.textContent = n === 1 ? 'Step 3 of 5' : 'Step 4 of 5';
    bar.style.width = Math.round((n === 1 ? 3 : 4) / 5 * 100) + '%';
  }
  function notYet(reason){
    answers.not_yet = reason; sset('u365_app', answers);
    steps.forEach(function(s){ s.classList.remove('on'); });
    bar.parentNode.style.visibility = 'hidden';
    var why = document.getElementById('why'); if (why && NOT_YET[reason]) why.textContent = NOT_YET[reason];
    notYetStep.classList.add('on'); bringIntoView();
  }

  root.addEventListener('click', function(e){
    var o = e.target.closest('.opt');
    if (o){
      var step = o.closest('.step'), key = step.dataset.step, val = o.dataset.v;
      step.querySelectorAll('.opt').forEach(function(x){ x.classList.remove('sel'); x.setAttribute('aria-pressed','false'); });
      o.classList.add('sel'); o.setAttribute('aria-pressed','true');
      answers[key] = val; sset('u365_app', answers);
      setTimeout(function(){
        if (key === 'owner' && val === 'no') return notYet('owner');
        if (key === 'revenue' && val === 'no') return notYet('revenue');
        show(idx + 1, true);
      }, 160);
      return;
    }
    if (e.target.closest('.skip')){ answers.change = 'skipped'; sset('u365_app', answers); return show(idx + 1, true); }
    if (e.target.closest('.restart')){ delete answers.not_yet; root.querySelectorAll('.opt.sel').forEach(function(x){ x.classList.remove('sel'); x.setAttribute('aria-pressed','false'); }); return show(0, true); }
    if (e.target.closest('.back') && steps[idx].dataset.step === 'contact' && cpart === 2) return contactPart(1);
    if (e.target.closest('.back') && idx > 0) show(idx - 1, true);
  });

  var form = document.getElementById('contact-form');
  form.addEventListener('submit', function(e){
    e.preventDefault();
    var f = form.elements, err = form.querySelector('.err');
    var phone = f.phone.value.replace(/\D/g,'');
    if (!f.first.value.trim()) return err.textContent = 'Add your first name.';
    if (!/^\S+@\S+\.\S+$/.test(f.email.value)) return err.textContent = 'Check your email address.';
    if (cpart === 1){ err.textContent = ''; contactPart(2); f.phone.focus(); return; }
    if (phone.length < 10) return err.textContent = 'Add a mobile number so we can confirm your call.';
    err.textContent = '';
    answers.first = f.first.value.trim(); answers.email = f.email.value.trim(); answers.phone = f.phone.value.trim(); answers.sms = f.sms.checked;
    sset('u365_app', answers);
    postLead(answers);
    show(idx + 1, true);
  });

  function buildCalendar(){
    var f = document.getElementById('ghl-cal');
    if (f) f.parentNode.innerHTML = '<p class="micro">Preview only: the booking calendar is switched off here. Nothing was sent.</p>';
  }
  show(0, false);
}

function startConfirmed(){
  var el = document.getElementById('when'); if (!el) return;
  var p = new URLSearchParams(location.search), t = p.get('t'), n = p.get('n');
  if (n) document.getElementById('hi').textContent = 'You’re booked, ' + n + '.';
  if (t){
    var dt = new Date(t);
    if (!isNaN(dt)) el.textContent = fmtDay(dt) + ' at ' + fmtTime(dt) + ' (' + tzName() + ')';
  }
}

// VSL: plays muted as a preview under a big play button. The click restarts it with sound.
// Without JavaScript the video keeps its normal controls.
function startVsl(){
  var v = document.querySelector('.vsl-video'); if (!v || v.dataset.cover) return;
  v.dataset.cover = '1';
  var b = document.createElement('button');
  b.type = 'button'; b.className = 'vsl-cover'; b.setAttribute('aria-label', 'Play the video with sound');
  b.innerHTML = '<span class="big-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5v17l15-8.5z"/></svg></span><span class="big-label">Click to play with sound</span>';
  v.parentNode.appendChild(b);
  v.controls = false; v.muted = true; v.loop = true;
  if (!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData))) { var p = v.play(); if (p) p.catch(function(){}); }
  b.addEventListener('click', function(){
    b.remove(); v.loop = false; v.currentTime = 0; v.muted = false; v.controls = true; v.play();
  });
}

ready(function(){ startVsl(); startApply(); startConfirmed(); });
