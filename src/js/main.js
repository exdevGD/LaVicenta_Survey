
(function () {
  'use strict';

  var raw = '__SITE_CFG__';
  if (raw.charAt(0) === '_') return; 

  var cfg;
  try { cfg = JSON.parse(atob(raw)); } catch (e) { return; }

  var root = document.documentElement;

  function urlOficial() {
    var canon = document.querySelector('link[rel="canonical"]');
    var href = canon && canon.getAttribute('href');
    return href && href.indexOf(cfg.u) === 0 ? href : cfg.u;
  }

  function ocultar() {
    root.style.setProperty('display', 'none', 'important');
  }

  var host = String(location.hostname).toLowerCase();
  if (location.protocol === 'file:' || cfg.h.indexOf(host) === -1) {
    ocultar();
    try { location.replace(urlOficial()); } catch (e) { /* queda oculta */ }
    return;
  }

  if (window.top !== window.self) {
    ocultar();
    try { window.top.location.replace(location.href); } catch (e) { /* iframe con sandbox: queda oculta */ }
  }
})();
