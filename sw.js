importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js');

const CACHE_NAME = 'mc-burgers-pwa-shell-v2';
const APP_SHELL = ['./', './index.html', './manifest.json', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-512-maskable.png'];
const APP_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwAeDMhTHaiPWBKWeIeWmh0D9-FAKhvoDrsZ8rP5HPldMW5GcKhPMtWCIReblSnHoh94A/exec';
const firebaseConfig = {
  apiKey: 'AIzaSyBqqnJB_b6U9wROx8_zDw64NXD7F2Y0gaM',
  authDomain: 'mc-burgers-pos.firebaseapp.com',
  projectId: 'mc-burgers-pos',
  storageBucket: 'mc-burgers-pos.firebasestorage.app',
  messagingSenderId: '957910401334',
  appId: '1:957910401334:web:3f4dc873b61f5d5d21f397'
};
if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))));
  self.clients.claim();
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin === self.location.origin && request.method === 'GET') {
    event.respondWith(fetch(request).then(response => {
      const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put(request, copy)); return response;
    }).catch(() => caches.match(request)));
  }
});

async function notifyOpenClients(data) {
  const windows = await self.clients.matchAll({type:'window', includeUncontrolled:true});
  windows.forEach(client => client.postMessage(data));
}
async function closeOrderNotifications(orderId) {
  const list = await self.registration.getNotifications({tag:'mc-order-'+orderId});
  list.forEach(notification => notification.close());
  await notifyOpenClients({type:'CLEAR_ORDER', orderId:String(orderId)});
}

messaging.onBackgroundMessage(async payload => {
  const data = payload.data || {};
  if (data.type === 'CLEAR_ORDER') {
    await closeOrderNotifications(data.orderId);
    return;
  }
  if (data.type === 'NEW_ORDER') {
    await self.registration.showNotification(data.title || 'NUEVO PEDIDO MC BURGERS', {
      body:data.body || 'Hay un pedido nuevo para atender.',
      icon:'./icons/icon-192.png', badge:'./icons/icon-192.png',
      tag:'mc-order-'+data.orderId, renotify:true, requireInteraction:true,
      data:{orderId:data.orderId, deviceId:data.deviceId, deviceSecret:data.deviceSecret, url:'./'}
    });
  }
});

self.addEventListener('notificationclick', event => {
  const data = event.notification.data || {};
  const orderId = String(data.orderId || '');
  event.notification.close();
  event.waitUntil((async () => {
    if (orderId && data.deviceId && data.deviceSecret) {
      const body = new URLSearchParams({action:'ack', orderId, deviceId:data.deviceId, deviceSecret:data.deviceSecret});
      try { await fetch(APP_SCRIPT_URL, {method:'POST', mode:'no-cors', headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'}, body:body.toString()}); } catch(e) {}
      await closeOrderNotifications(orderId);
      await notifyOpenClients({type:'PUSH_CLICKED', orderId});
    }
    const windows = await self.clients.matchAll({type:'window', includeUncontrolled:true});
    for (const client of windows) {
      if ('focus' in client) { await client.focus(); return; }
    }
    await self.clients.openWindow('./');
  })());
});
