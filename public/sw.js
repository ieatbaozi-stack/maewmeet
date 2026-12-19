/*
 * maewmeet service worker — Web Push เท่านั้น (ADR 0018 §2 · WEB_PUSH_CONTRACT §2) · เจ้าของ: frontend
 *
 * - มีแค่ install/activate/push/notificationclick · ไม่มี fetch handler ไม่มี cache ไม่มี importScripts
 *   (ไม่ให้ข้อมูลส่วนตัวค้างหลังออกจากระบบ · สอดคล้อง #63)
 * - push: แสดงแจ้งเตือนเสมอ (Safari ถอนสิทธิ์ถ้ารับ push แล้วไม่แสดง) · payload เสีย/ว่าง → ข้อความกลางตามภาษาของเครื่อง
 * - notificationclick: รับเฉพาะ path ภายใน (ขึ้นต้น "/" ไม่ใช่ "//") ไม่งั้นเปิด /notifications
 * - payload รูป Declarative Web Push: { web_push: 8030, notification: { title, body, navigate, lang, dir, tag, data: { url } } }
 * - ไฟล์นี้ไม่ผ่าน bundler (ไม่มี import) · ข้อความกลางฝังไว้ที่นี่ (TH/EN) ให้ตรงกับ messages/*.json คีย์ push.fallback.*
 */
"use strict";

var FALLBACK = {
  th: { title: "แมวเจอกัน", body: "มีการแจ้งเตือนใหม่", lang: "th" },
  en: { title: "maewmeet", body: "You have a new notification", lang: "en" },
};
var DEFAULT_URL = "/notifications";
var ICON = "/brand/app/icon-192.png";

function pickFallback() {
  var lang = "";
  try {
    lang = String((self.navigator && self.navigator.language) || "").toLowerCase();
  } catch {
    lang = "";
  }
  return lang.indexOf("th") === 0 ? FALLBACK.th : FALLBACK.en;
}

/** path ภายในเท่านั้น: ขึ้นต้น "/" · ไม่ใช่ "//" · ไม่มี "\" หรืออักขระควบคุม · แปลงเป็น URL แล้วต้องอยู่ origin เดิม — อย่างอื่น → /notifications */
function safePath(value) {
  if (typeof value !== "string") return DEFAULT_URL;
  if (value.charAt(0) !== "/" || value.charAt(1) === "/" || value.indexOf("\\") !== -1) return DEFAULT_URL;
  for (var i = 0; i < value.length; i++) if (value.charCodeAt(i) < 32) return DEFAULT_URL;
  try {
    var u = new URL(value, self.location.origin);
    if (u.origin !== self.location.origin) return DEFAULT_URL;
    return u.pathname + u.search + u.hash;
  } catch {
    return DEFAULT_URL;
  }
}

function readPayload(event) {
  try {
    if (!event.data) return null;
    var json = event.data.json();
    return json && typeof json === "object" ? json : null;
  } catch {
    return null;
  }
}

function str(v) {
  return typeof v === "string" && v.length > 0 ? v : null;
}

function buildNotification(payload) {
  var fb = pickFallback();
  var n = payload && typeof payload.notification === "object" && payload.notification ? payload.notification : null;
  var title = n ? str(n.title) : null;
  var body = n ? str(n.body) : null;
  var data = n && typeof n.data === "object" && n.data ? n.data : null;
  var options = {
    // ไม่มี title ที่ใช้ได้ → ข้อความกลางทั้งชุด (ไม่ผสมครึ่งๆ กับ body ของ payload ที่เสีย)
    body: title ? body || "" : fb.body,
    icon: ICON,
    badge: ICON,
    lang: (n && str(n.lang)) || fb.lang,
    dir: n && (n.dir === "ltr" || n.dir === "rtl" || n.dir === "auto") ? n.dir : "auto",
    data: { url: safePath(data ? data.url : null) },
  };
  var tag = n ? str(n.tag) : null;
  if (tag) options.tag = tag;
  return { title: title || fb.title, options: options };
}

self.addEventListener("install", function () {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", function (event) {
  var built = buildNotification(readPayload(event));
  event.waitUntil(
    self.registration.showNotification(built.title, built.options).catch(function () {
      // แสดงแบบเต็มไม่ได้ (เช่น tag/option แปลกจากเบราว์เซอร์) → ลองแบบเปล่าที่สุด ไม่ปล่อยให้ push จบโดยไม่แสดง
      var fb = pickFallback();
      return self.registration.showNotification(built.title || fb.title, { body: built.options.body || fb.body, data: built.options.data });
    }),
  );
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var data = event.notification.data;
  var path = safePath(data && typeof data === "object" ? data.url : null);
  event.waitUntil(openApp(path));
});

function openApp(path) {
  var abs = new URL(path, self.location.origin).href;
  return self.clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then(function (list) {
      var mine = null;
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (c.url && c.url.indexOf(self.location.origin) === 0) {
          mine = c;
          // หน้าต่างที่มองเห็นอยู่ก่อน
          if (c.visibilityState === "visible") break;
        }
      }
      if (!mine) return self.clients.openWindow(abs);
      return Promise.resolve(typeof mine.focus === "function" ? mine.focus() : mine)
        .then(function (focused) {
          var target = focused || mine;
          return typeof target.navigate === "function" ? target.navigate(abs) : self.clients.openWindow(abs);
        })
        .catch(function () {
          return self.clients.openWindow(abs);
        });
    })
    .catch(function () {
      return self.clients.openWindow(abs);
    });
}
