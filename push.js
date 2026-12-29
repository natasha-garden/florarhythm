/* FloraRhythm Push & Settings Module — Copyright (c) 2026 Natallia Stryhun */
(function () {
  const PUSH_WORKER_URL = 'https://' + 'florarhythm-push.kreker5310.workers.dev';
  const VAPID_PUBLIC_KEY = 'BHnoqjOlRJeqjwX192FzLqN7TfDKXv-WHhesA7xCkIwAnmaYVv9n58l0Uf9gmjRPzhw-ePIcn2CDSRNRaBYC9gU';

  const PUSH_I18N = {
    ru: {
      settings_title: "⚙️ Настройки уведомлений",
      notif_sec_title: "🔔 Утренние Push-уведомления (07:00)",
      notif_sec_desc: "Приложение пришлет напоминание в шторку телефона в 7:00 утра в день, когда хотя бы одному растению понадобится полив.",
      btn_push_on: "🔔 Включить / Обновить",
      btn_push_off: "🔕 Отключить",
      close: "Закрыть",
      status_active: "✅ <b>Активны на этом устройстве</b><br>Следующая дата проверки на сервере: ",
      status_no_date: "пока нет растений с рассчитанным графиком (нужно минимум 2 полива)",
      status_off: "⚪ <b>Отключены</b> на этом устройстве.",
      status_blocked: "🚫 <b>Заблокированы в браузере.</b> Разрешите уведомления для этого сайта в настройках телефона.",
      status_ios: "📲 <b>Для iPhone:</b> сначала добавьте сайт на экран «Домой» («Поделиться» → «На экран Домой») и откройте с ярлыка.",
      test_title: "🌱 FloraRhythm",
      test_body: "Уведомления подключены! Мы напомним в 7:00 утра, когда придет время полива."
    },
    en: {
      settings_title: "⚙️ Notification Settings",
      notif_sec_title: "🔔 Morning Push Notifications (07:00)",
      notif_sec_desc: "Get a notification on your phone at 7:00 AM on the day any of your plants needs watering.",
      btn_push_on: "🔔 Enable / Sync",
      btn_push_off: "🔕 Disable",
      close: "Close",
      status_active: "✅ <b>Active on this device</b><br>Next scheduled server check: ",
      status_no_date: "no watering rhythm calculated yet (log at least 2 waterings)",
      status_off: "⚪ <b>Disabled</b> on this device.",
      status_blocked: "🚫 <b>Blocked in browser.</b> Allow notifications for this site in your phone settings.",
      status_ios: "📲 <b>For iPhone:</b> first add this page to your Home Screen (Share → Add to Home Screen) and open from the icon.",
      test_title: "🌱 FloraRhythm",
      test_body: "Notifications enabled! We'll remind you at 7:00 AM when watering is due."
    }
  };

  function pt(key) {
    const lang = (typeof currentLang !== 'undefined' ? currentLang : localStorage.getItem('florarhythm_lang')) || 'ru';
    return (PUSH_I18N[lang] && PUSH_I18N[lang][key]) || PUSH_I18N.ru[key] || key;
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
  }

  // Расчет ближайшей даты полива и обновление бейджа на иконке
  function computeEarliestDateAndBadge() {
    if (typeof cards === 'undefined' || typeof analyzeWatering !== 'function') return null;
    let earliest = null;
    let dueCount = 0;

    cards.forEach(card => {
      const stats = analyzeWatering(card);
      if (stats.isDue) dueCount++;
      if (stats.avgDays && stats.lastDate) {
        const targetMs = stats.lastDate.getTime() + (stats.avgDays + (stats.snoozeDays || 0)) * 24 * 60 * 60 * 1000;
        const targetDate = new Date(targetMs);
        const iso = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}-${String(targetDate.getDate()).padStart(2, '0')}`;
        if (!earliest || iso < earliest) earliest = iso;
      }
    });

    if ('setAppBadge' in navigator) {
      if (dueCount > 0) navigator.setAppBadge(dueCount).catch(() => {});
      else if ('clearAppBadge' in navigator) navigator.clearAppBadge().catch(() => {});
    }
    return earliest;
  }

  async function syncPushSchedule() {
    const nextWaterDate = computeEarliestDateAndBadge();
    if (localStorage.getItem('florarhythm_push_muted') === 'true') return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    if (Notification.permission !== 'granted') return;

    try {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
        });
      }
      const lang = (typeof currentLang !== 'undefined' ? currentLang : 'ru');
      await fetch(PUSH_WORKER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription: sub, nextWaterDate, lang })
      });
    } catch (e) {}
  }

  // Делаем функцию доступной для вызова из index.html
  window.syncPushSchedule = syncPushSchedule;

  // Автоматическая вставка кнопки ⚙️ и модального окна настроек
  function injectSettingsUI() {
    const actions = document.querySelector('.header-actions');
    if (actions && !document.getElementById('pushSettingsBtn')) {
      const btn = document.createElement('button');
      btn.id = 'pushSettingsBtn';
      btn.className = 'pill-btn';
      btn.style.padding = '6px 9px';
      btn.textContent = '⚙️';
      btn.onclick = openSettingsModal;
      actions.appendChild(btn);
    }

    if (!document.getElementById('pushSettingsModal')) {
      const modal = document.createElement('div');
      modal.className = 'modal-overlay';
      modal.id = 'pushSettingsModal';
      modal.innerHTML = `
        <div class="modal-sheet">
          <div class="modal-title" id="psModalTitle"></div>
          <div class="guide-section">
            <div class="guide-section-title" id="psSecTitle"></div>
            <p class="legal-text" style="font-size:13px; color:var(--text-muted); margin-bottom:10px;" id="psSecDesc"></p>
            <div id="pushStatusBox" style="padding:10px 12px; border-radius:12px; background:#eef2e6; font-size:13px; margin-bottom:12px; line-height:1.4;"></div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button class="btn btn-save" id="btnEnablePush"></button>
              <button class="btn btn-cancel" id="btnDisablePush" style="color:#b83b3b;"></button>
            </div>
          </div>
          <div class="modal-actions">
            <button class="btn btn-cancel" id="psCloseBtn"></button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
      document.getElementById('psCloseBtn').onclick = () => modal.classList.remove('open');
      document.getElementById('btnEnablePush').onclick = enablePushFromSettings;
      document.getElementById('btnDisablePush').onclick = disablePushFromSettings;
    }
  }

  function openSettingsModal() {
    document.getElementById('psModalTitle').textContent = pt('settings_title');
    document.getElementById('psSecTitle').textContent = pt('notif_sec_title');
    document.getElementById('psSecDesc').textContent = pt('notif_sec_desc');
    document.getElementById('btnEnablePush').textContent = pt('btn_push_on');
    document.getElementById('btnDisablePush').textContent = pt('btn_push_off');
    document.getElementById('psCloseBtn').textContent = pt('close');
    updateSettingsStatusUI();
    document.getElementById('pushSettingsModal').classList.add('open');
  }

  function updateSettingsStatusUI() {
    const box = document.getElementById('pushStatusBox');
    const btnOn = document.getElementById('btnEnablePush');
    const btnOff = document.getElementById('btnDisablePush');

    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const isMuted = localStorage.getItem('florarhythm_push_muted') === 'true';

    if (!('Notification' in window) || !('PushManager' in window)) {
      box.innerHTML = (isIOS && !isStandalone) ? pt('status_ios') : pt('status_off');
      btnOn.style.display = 'none';
      btnOff.style.display = 'none';
      return;
    }

    if (Notification.permission === 'denied') {
      box.innerHTML = pt('status_blocked');
      btnOn.style.display = 'none';
      btnOff.style.display = 'none';
      return;
    }

    btnOn.style.display = 'block';

    if (Notification.permission === 'granted' && !isMuted) {
      const nextDate = computeEarliestDateAndBadge();
      const dateText = nextDate ? `<b>${nextDate}</b>` : pt('status_no_date');
      box.innerHTML = pt('status_active') + dateText;
      btnOff.style.display = 'block';
    } else {
      box.innerHTML = pt('status_off');
      btnOff.style.display = 'none';
    }
  }

  async function enablePushFromSettings() {
    const box = document.getElementById('pushStatusBox');
    localStorage.removeItem('florarhythm_push_muted');
    box.textContent = '⏳ ...';

    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        await syncPushSchedule();
        const reg = await navigator.serviceWorker.ready;
        reg.showNotification(pt('test_title'), { body: pt('test_body'), icon: './icon.png' }).catch(() => {});
      }
    } catch (e) {}

    updateSettingsStatusUI();
    if (typeof renderTopBanners === 'function') renderTopBanners();
  }

  async function disablePushFromSettings() {
    const box = document.getElementById('pushStatusBox');
    box.textContent = '⏳ ...';
    localStorage.setItem('florarhythm_push_muted', 'true');

    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await fetch(PUSH_WORKER_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ subscription: sub, nextWaterDate: null })
          });
          await sub.unsubscribe();
        }
      }
    } catch (e) {}

    updateSettingsStatusUI();
    if (typeof renderTopBanners === 'function') renderTopBanners();
  }

  window.addEventListener('load', () => {
    injectSettingsUI();
    syncPushSchedule();
  });
})();
