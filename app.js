const MENSAJES_ERROR = {
  1: 'PERMISSION_DENIED: el usuario rechazó el acceso al GPS.',
  2: 'POSITION_UNAVAILABLE: señal satelital o red no disponible.',
  3: 'TIMEOUT: se agotó el tiempo de espera.',
};
const OPCIONES = { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 };
const RADIO_LLEGADA_M = 30;

const $ = (id) => document.getElementById(id);
const mapa = L.map('mapa').setView([23.6345, -102.5528], 4);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; OpenStreetMap',
}).addTo(mapa);

let marcador = null;
let watchId = null;

function mostrarPosicion(latitude, longitude) {
  $('coordenadas').textContent = `${latitude}, ${longitude}`;
  if (marcador) {
    marcador.setLatLng([latitude, longitude]);
  } else {
    marcador = L.marker([latitude, longitude]).addTo(mapa).bindPopup('Ubicación actual').openPopup();
  }
  if (destino) {
    mapa.fitBounds(L.latLngBounds([latitude, longitude], destino.getLatLng()), { padding: [40, 40], maxZoom: 17 });
  } else {
    mapa.setView([latitude, longitude], 16);
  }
}

// Marcador rojo del destino (se muestra junto al de mi ubicación)
let destino = null;
let areaDestino = null;
function mostrarDestino() {
  const lat = parseFloat($('dest-lat').value);
  const lng = parseFloat($('dest-lng').value);
  if (isNaN(lat) || isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
  if (destino) {
    destino.setLatLng([lat, lng]);
    areaDestino.setLatLng([lat, lng]);
  } else {
    destino = L.circleMarker([lat, lng], { radius: 9, color: '#b00020', fillColor: '#e53935', fillOpacity: 0.9 })
      .addTo(mapa).bindPopup('Destino');
    areaDestino = L.circle([lat, lng], { radius: RADIO_LLEGADA_M, color: '#b00020', weight: 1, fillOpacity: 0.1 }).addTo(mapa);
  }
  if (marcador) {
    mapa.fitBounds(L.latLngBounds(marcador.getLatLng(), [lat, lng]), { padding: [40, 40], maxZoom: 17 });
  } else {
    mapa.setView([lat, lng], 16);
  }
}
$('dest-lat').addEventListener('change', mostrarDestino);
$('dest-lng').addEventListener('change', mostrarDestino);

// Corrige el tamaño del mapa al girar el teléfono o cambiar la ventana
window.addEventListener('resize', () => mapa.invalidateSize());

function manejarError(err) {
  let msg = MENSAJES_ERROR[err.code] || err.message;
  if (!window.isSecureContext) {
    msg += ' (La página no está en HTTPS: el navegador bloquea la ubicación sin preguntar. Abre la app desde una URL https://)';
  } else if (err.code === 1) {
    msg += ' Si nunca apareció la pregunta, activa la ubicación para este sitio/app en los ajustes del navegador o del teléfono y vuelve a intentar.';
  }
  $('error').textContent = msg;
  $('coordenadas').textContent = 'Esperando coordenadas...';
}

// Muestra el estado del permiso (granted / prompt / denied) para ayudar a diagnosticar
if (navigator.permissions && navigator.permissions.query) {
  navigator.permissions.query({ name: 'geolocation' }).then((p) => {
    const mostrar = () => {
      $('permiso').textContent = 'Permiso de ubicación: ' + p.state +
        (window.isSecureContext ? '' : ' (sin HTTPS)');
    };
    mostrar();
    p.onchange = mostrar;
  }).catch(() => {});
}

function soportado() {
  if ('geolocation' in navigator) return true;
  $('error').textContent = 'Tu navegador no soporta geolocalización.';
  return false;
}

$('btn-ubicar').addEventListener('click', () => {
  $('error').textContent = '';
  if (!soportado()) return;
  navigator.geolocation.getCurrentPosition(
    (pos) => mostrarPosicion(pos.coords.latitude, pos.coords.longitude),
    manejarError,
    OPCIONES
  );
});

// Reto: watchPosition + vibración al llegar
$('btn-destino').addEventListener('click', () => {
  if (!soportado()) return;
  navigator.geolocation.getCurrentPosition((pos) => {
    $('dest-lat').value = pos.coords.latitude;
    $('dest-lng').value = pos.coords.longitude;
    $('llegada').hidden = true;
    mostrarDestino();
  }, manejarError, OPCIONES);
});

$('btn-seguir').addEventListener('click', () => {
  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
    $('btn-seguir').textContent = 'Iniciar seguimiento';
    return;
  }
  $('error').textContent = '';
  $('llegada').hidden = true;
  if (!soportado()) return;
  watchId = navigator.geolocation.watchPosition((pos) => {
    const { latitude, longitude } = pos.coords;
    mostrarPosicion(latitude, longitude);
    const lat = parseFloat($('dest-lat').value);
    const lng = parseFloat($('dest-lng').value);
    if (!isNaN(lat) && !isNaN(lng) && mapa.distance([latitude, longitude], [lat, lng]) <= RADIO_LLEGADA_M) {
      $('llegada').hidden = false;
    }
  }, manejarError, OPCIONES);
  $('btn-seguir').textContent = 'Detener seguimiento';
});

$('btn-vibrar').addEventListener('click', () => {
  if ('vibrate' in navigator) navigator.vibrate([200, 100, 200]);
  else alert('Este dispositivo no soporta vibración.');
});

// Registro del Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.error('SW error:', e));
  });
}
