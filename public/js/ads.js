// =============================================================================
//  PUBLICIDAD: AdSense para juegos (H5 Games Ads / Ad Placement API)
//  -----------------------------------------------------------
//    Ads.breakThen("nombre", seguir)   anuncio entre pantallas y luego seguir()
//    Ads.busy                          hay un anuncio en curso
//
//  Apagado mientras CLIENT esté vacío. Se configura con:
//    node tools/adsense.mjs ca-pub-XXXXXXXXXXXXXXXX
//  Nunca se anuncia en plena carrera ni en el modo online (el anfitrión
//  congelaría a los invitados).
// =============================================================================

const Ads = (function () {
  "use strict";

  const CLIENT = "";      // ID de editor, "ca-pub-..."
  const TEST = true;      // anuncios de prueba; false al salir en vivo

  let ready = false;      // el script de Google cargó (no lo bloqueó nada)
  let busy = false;

  if (CLIENT) {
    window.adsbygoogle = window.adsbygoogle || [];
    const script = document.createElement("script");
    script.async = true;
    script.crossOrigin = "anonymous";
    script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + CLIENT;
    script.dataset.adFrequencyHint = "120s";   // como mucho uno cada 2 minutos
    if (TEST) script.dataset.adbreakTest = "on";
    document.head.appendChild(script);
    window.adsbygoogle.push({ preloadAdBreaks: "on", sound: "on", onReady: () => { ready = true; } });
  }

  function breakThen(name, next) {
    if (!ready) { next(); return; }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      busy = false;
      next();
    };
    busy = true;
    const timer = setTimeout(finish, 2000);   // si Google no responde, se sigue
    window.adsbygoogle.push({
      type: "next",
      name,
      beforeAd: () => clearTimeout(timer),
      adBreakDone: finish,
    });
  }

  return { breakThen, get busy() { return busy; } };
})();
