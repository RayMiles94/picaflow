// public/js/pwa.js — PWA registration, install prompt, and push notifications

(function () {
  'use strict';

  /* ─── Utility: convert base64 VAPID key to Uint8Array ─────────────────────── */
  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    return Uint8Array.from([...rawData].map(char => char.charCodeAt(0)));
  }

  /* ─── Service Worker Registration ─────────────────────────────────────────── */
  let swRegistration = null;

  async function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      console.warn('Service workers not supported');
      return null;
    }

    try {
      swRegistration = await navigator.serviceWorker.register('/service-worker.js', {
        scope: '/'
      });
      console.log('✅ Service Worker registered, scope:', swRegistration.scope);

      // Handle SW updates
      swRegistration.addEventListener('updatefound', () => {
        const newWorker = swRegistration.installing;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            showUpdateBanner();
          }
        });
      });

      return swRegistration;
    } catch (err) {
      console.error('Service Worker registration failed:', err);
      return null;
    }
  }

  /** Show a subtle update available banner */
  function showUpdateBanner() {
    const banner = document.createElement('div');
    banner.className = 'pf-toast info';
    banner.style.cssText = 'position:fixed;bottom:24px;left:24px;z-index:9999;cursor:pointer;';
    banner.innerHTML = '<i class="bi bi-arrow-clockwise me-2"></i>Update available — click to reload';
    banner.addEventListener('click', () => window.location.reload());
    document.body.appendChild(banner);
  }

  /* ─── PWA Install Prompt ────────────────────────────────────────────────── */
  let deferredInstallPrompt = null;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;

    // Show install button in navbar
    const $installBtn = $('#installBtn');
    if ($installBtn.length) {
      $installBtn.removeClass('d-none');
    }
  });

  // Handle install button click
  $(document).on('click', '#installBtn', async function () {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    console.log(`Install prompt outcome: ${outcome}`);
    if (outcome === 'accepted') {
      $('#installBtn').addClass('d-none');
      deferredInstallPrompt = null;
    }
  });

  window.addEventListener('appinstalled', () => {
    console.log('✅ PicaFlow installed as PWA');
    $('#installBtn').addClass('d-none');
    deferredInstallPrompt = null;
  });

  /* ─── Push Notifications ────────────────────────────────────────────────── */

  /**
   * Request notification permission and subscribe to push
   */
  async function requestNotificationPermission() {
    if (!('Notification' in window) || !('PushManager' in window)) {
      alert('Push notifications are not supported in your browser.');
      return false;
    }

    // Ask for permission
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      console.warn('Notification permission denied');
      if (window.updateNotifUI) window.updateNotifUI(false);
      return false;
    }

    // Subscribe to push
    try {
      const reg = swRegistration || await navigator.serviceWorker.ready;
      const vapidKey = window.VAPID_PUBLIC_KEY;

      if (!vapidKey || vapidKey === 'undefined') {
        console.warn('No VAPID key available');
        return false;
      }

      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey)
      });

      // Send subscription to server
      const res = await fetch('/api/settings/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subscription.toJSON())
      });

      const data = await res.json();
      if (data.success) {
        console.log('✅ Push subscription saved');
        if (window.updateNotifUI) window.updateNotifUI(true);

        // Show a welcome notification immediately
        if (reg.showNotification) {
          reg.showNotification('PicaFlow Notifications Enabled!', {
            body: 'You\'ll receive a new photo every minute.',
            icon: '/icons/icon-192.png',
            badge: '/icons/icon-96.png',
            tag: 'picaflow-welcome'
          });
        }
        return true;
      }
    } catch (err) {
      console.error('Push subscription failed:', err);
    }

    if (window.updateNotifUI) window.updateNotifUI(false);
    return false;
  }

  /**
   * Unsubscribe from push notifications
   */
  async function unsubscribeNotifications() {
    try {
      const reg = swRegistration || await navigator.serviceWorker.ready;
      const subscription = await reg.pushManager.getSubscription();

      if (subscription) {
        // Notify server
        await fetch('/api/settings/push/unsubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: subscription.endpoint })
        });
        await subscription.unsubscribe();
      }

      if (window.updateNotifUI) window.updateNotifUI(false);
      console.log('Push notifications disabled');
    } catch (err) {
      console.error('Unsubscribe error:', err);
    }
  }

  /**
   * Check current notification subscription status on load
   */
  async function checkNotificationStatus() {
    if (!swRegistration || !('PushManager' in window)) return;

    try {
      const subscription = await swRegistration.pushManager.getSubscription();
      const isSubscribed = !!subscription && Notification.permission === 'granted';
      if (window.updateNotifUI) window.updateNotifUI(isSubscribed);
    } catch (err) {
      console.warn('Could not check notification status:', err);
    }
  }

  /* ─── Public API ────────────────────────────────────────────────────────── */
  window.PicaFlowPWA = {
    requestNotificationPermission,
    unsubscribeNotifications,
    checkNotificationStatus
  };

  /* ─── Init on DOM ready ─────────────────────────────────────────────────── */
  async function init() {
    // Register service worker
    await registerServiceWorker();

    // Check existing notification status
    await checkNotificationStatus();

    // If first visit and notifications never asked, prompt after 3 seconds
    const notifAsked = localStorage.getItem('pf_notif_asked');
    if (!notifAsked && 'Notification' in window && Notification.permission === 'default') {
      setTimeout(() => {
        localStorage.setItem('pf_notif_asked', 'true');
        // Show a gentle prompt rather than immediately requesting
        showNotificationPrompt();
      }, 3000);
    }
  }

  /** Show a gentle notification permission prompt */
  function showNotificationPrompt() {
    const $prompt = $(`
      <div class="pf-toast info" style="cursor:pointer;max-width:360px;">
        <div>
          <div style="font-weight:500;margin-bottom:4px;">
            <i class="bi bi-bell me-2"></i>Enable photo notifications?
          </div>
          <div style="font-size:12px;opacity:0.7;">Get a fresh photo every minute</div>
          <div style="display:flex;gap:8px;margin-top:10px;">
            <button id="notifYes" style="padding:5px 14px;background:var(--accent);color:#fff;border:none;border-radius:6px;font-size:13px;cursor:pointer;">Yes please!</button>
            <button id="notifNo" style="padding:5px 14px;background:transparent;color:var(--text-secondary);border:1px solid var(--border);border-radius:6px;font-size:13px;cursor:pointer;">Maybe later</button>
          </div>
        </div>
      </div>
    `).appendTo('.pf-toast-container');

    $prompt.find('#notifYes').on('click', async () => {
      $prompt.remove();
      await requestNotificationPermission();
    });

    $prompt.find('#notifNo').on('click', () => {
      $prompt.remove();
    });

    // Auto-dismiss after 8 seconds
    setTimeout(() => $prompt.fadeOut(300, () => $prompt.remove()), 8000);
  }

  // Run init once DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
