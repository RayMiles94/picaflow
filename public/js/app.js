// public/js/app.js — PicaFlow main client script
// Uses jQuery for DOM/AJAX, Handlebars for templating

$(function () {
  'use strict';

  /* ─── State ───────────────────────────────────────────────────────────────── */
  const state = {
    page: 1,
    limit: 20,
    cols: 2,
    images: [],          // current page images
    lightboxIndex: 0,    // index of open lightbox image
    theme: 'dark',
    loading: false
  };

  /* ─── Handlebars templates (compiled once) ───────────────────────────────── */
  const imageTpl  = Handlebars.compile($('#imageTpl').html());
  const toastTpl  = Handlebars.compile($('#toastTpl').html());

  /* ─── DOM refs ───────────────────────────────────────────────────────────── */
  const $grid       = $('#imageGrid');
  const $spinner    = $('#loadingSpinner');
  const $error      = $('#errorState');
  const $pagination = $('#pagination');
  const $prevPage   = $('#prevPage');
  const $nextPage   = $('#nextPage');
  const $pageDots   = $('#pageDots');
  const $pageInfo   = $('#pageInfo');
  const $countLabel = $('#countLabel');
  const $heroBg     = $('#heroBg');
  const $lbImg      = $('#lightboxImg');
  const $lbAuthor   = $('#lbAuthor');
  const $lbId       = $('#lbId');
  const $lbDownload = $('#lbDownload');
  const $lbSpinner  = $('#lbSpinner');
  const $notifIcon  = $('#notifIcon');
  const $notifToggle = $('#notifToggle');

  /* ─── Toast container (appended once) ───────────────────────────────────── */
  const $toastContainer = $('<div class="pf-toast-container"></div>').appendTo('body');
  let toastCounter = 0;

  /**
   * Show a toast notification
   * @param {string} message
   * @param {'success'|'error'|'info'} type
   */
  function toast(message, type = 'info') {
    const iconMap = { success: 'bi-check-circle-fill', error: 'bi-x-circle-fill', info: 'bi-info-circle-fill' };
    const id = ++toastCounter;
    const html = toastTpl({ message, type, icon: iconMap[type] || iconMap.info, id });
    const $t = $(html).appendTo($toastContainer);
    setTimeout(() => $t.fadeOut(300, () => $t.remove()), 3500);
  }

  /* ─── Gallery loading ────────────────────────────────────────────────────── */
  function loadGallery(page = 1) {
    if (state.loading) return;
    state.loading = true;
    state.page = page;

    // Show spinner, hide grid and error
    $spinner.show();
    $grid.addClass('d-none');
    $error.addClass('d-none');
    $pagination.addClass('d-none');

    $.ajax({
      url: `/api/images?page=${page}&limit=${state.limit}`,
      method: 'GET',
      timeout: 12000
    })
    .done(function (res) {
      if (!res.success || !res.images.length) {
        showError('No images found. Please try again.');
        return;
      }

      state.images = res.images;

      // Render images using Handlebars template
      const html = imageTpl({ images: res.images });
      $grid.html(html);

      // Update hero background with first image
      if (res.images[0]) {
        updateHeroBg(res.images[0].url);
      }

      // Update counters
      $countLabel.text(`${res.images.length} photos`);
      $pageInfo.text(`Page ${page}`);

      // Show grid with animation reset trick
      $grid.removeClass('d-none');
      void $grid[0].offsetWidth; // reflow to restart animations

      // Show pagination
      updatePagination(page);
      $pagination.removeClass('d-none');

      if (res.fromCache) {
        toast('Showing cached photos — you may be offline', 'info');
      }
    })
    .fail(function (xhr) {
      const msg = xhr.responseJSON?.error || 'Failed to load gallery';
      showError(msg);
      toast(msg, 'error');
    })
    .always(function () {
      state.loading = false;
      $spinner.hide();
    });
  }

  /** Update hero background image with a crossfade */
  function updateHeroBg(url) {
    const img = new Image();
    img.onload = function () {
      $heroBg.css('background-image', `url(${url})`);
    };
    img.src = url;
  }

  /** Show error state */
  function showError(msg) {
    $spinner.hide();
    $grid.addClass('d-none');
    $('#errorMsg').text(msg);
    $error.removeClass('d-none');
    state.loading = false;
  }

  /** Build pagination dots & button states */
  function updatePagination(page) {
    $prevPage.prop('disabled', page <= 1);

    // Show dots for pages 1–5 (arbitrary window)
    $pageDots.empty();
    const windowSize = 5;
    for (let i = Math.max(1, page - 2); i <= page + 2; i++) {
      const $dot = $(`<button class="pf-page-dot ${i === page ? 'active' : ''}" data-page="${i}"></button>`);
      $pageDots.append($dot);
    }
  }

  /* ─── Lightbox ───────────────────────────────────────────────────────────── */
  function openLightbox(index) {
    const img = state.images[index];
    if (!img) return;
    state.lightboxIndex = index;

    // Show spinner while image loads
    $lbSpinner.show();
    $lbImg.css('opacity', 0);

    // Load full-resolution image (800x600 from picsum)
    const fullUrl = `https://picsum.photos/id/${img.id}/1200/900`;
    $lbImg.attr('src', fullUrl).attr('alt', `Photo by ${img.author}`);
    $lbAuthor.text(img.author || 'Unknown photographer');
    $lbId.text(`#${img.id}`);
    $lbDownload.attr('href', fullUrl);

    $lbImg.off('load error').on('load', function () {
      $lbSpinner.hide();
      $lbImg.css('opacity', 1);
    }).on('error', function () {
      $lbSpinner.hide();
      $lbImg.attr('src', img.thumbUrl).css('opacity', 1);
    });

    $('#lightboxModal').modal('show');
  }

  /** Navigate lightbox prev/next */
  function lightboxNav(dir) {
    const newIndex = state.lightboxIndex + dir;
    if (newIndex >= 0 && newIndex < state.images.length) {
      openLightbox(newIndex);
    }
  }

  /* ─── Event: open lightbox on card click ─────────────────────────────────── */
  $(document).on('click', '.pf-card, .pf-card-view-btn', function (e) {
    e.stopPropagation();
    const $card = $(this).closest('.pf-card');
    const index = parseInt($card.attr('data-index'));
    openLightbox(index);
  });

  /* ─── Lightbox navigation buttons ───────────────────────────────────────── */
  $('#lbPrev').on('click', () => lightboxNav(-1));
  $('#lbNext').on('click', () => lightboxNav(1));

  /* ─── Keyboard navigation ────────────────────────────────────────────────── */
  $(document).on('keydown', function (e) {
    if (!$('#lightboxModal').hasClass('show')) return;
    if (e.key === 'ArrowLeft')  lightboxNav(-1);
    if (e.key === 'ArrowRight') lightboxNav(1);
    if (e.key === 'Escape')     $('#lightboxModal').modal('hide');
  });

  /* ─── Pagination controls ────────────────────────────────────────────────── */
  $prevPage.on('click', () => loadGallery(state.page - 1));
  $nextPage.on('click', () => loadGallery(state.page + 1));

  $(document).on('click', '.pf-page-dot', function () {
    loadGallery(parseInt($(this).data('page')));
  });

  /* ─── Refresh button ─────────────────────────────────────────────────────── */
  $('#refreshBtn').on('click', function () {
    const $icon = $(this).find('i');
    $icon.addClass('spin-anim');
    setTimeout(() => $icon.removeClass('spin-anim'), 800);
    loadGallery(state.page);
  });

  /* ─── Random photo button ────────────────────────────────────────────────── */
  $('#randomBtn').on('click', function () {
    const $btn = $(this).prop('disabled', true);
    $.ajax({ url: '/api/images/random', method: 'GET', timeout: 8000 })
      .done(function (res) {
        if (res.success && res.image) {
          // Prepend random image to current set & open it
          state.images.unshift(res.image);
          updateHeroBg(res.image.url);
          toast(`Random photo by ${res.image.author}`, 'success');
          openLightbox(0);
        }
      })
      .fail(() => toast('Could not fetch random photo', 'error'))
      .always(() => $btn.prop('disabled', false));
  });

  /* ─── Retry button ───────────────────────────────────────────────────────── */
  $('#retryBtn').on('click', () => loadGallery(state.page));

  /* ─── Grid column toggle ─────────────────────────────────────────────────── */
  $('.pf-grid-btn').on('click', function () {
    const cols = parseInt($(this).data('cols'));
    state.cols = cols;
    $grid.removeClass('pf-grid-cols-2 pf-grid-cols-3 pf-grid-cols-4')
         .addClass(`pf-grid-cols-${cols}`);
    $('.pf-grid-btn').removeClass('active');
    $(this).addClass('active');

    // Save to settings
    $.ajax({ url: '/api/settings', method: 'PUT', contentType: 'application/json',
             data: JSON.stringify({ gallery_columns: cols }) });
  });

  /* ─── Settings modal ─────────────────────────────────────────────────────── */

  // Load settings when modal opens
  $('#settingsModal').on('show.bs.modal', function () {
    $.get('/api/settings', function (res) {
      if (!res.success) return;
      const s = res.settings;

      // Notifications toggle
      $('#notifSwitch').prop('checked', s.notifications_enabled === 'true');

      // Images per page
      $('.pf-count-btn').removeClass('active');
      $(`.pf-count-btn[data-count="${s.notification_interval || 20}"]`).addClass('active');

      // Theme
      applyTheme(s.theme || 'dark');
      $('.pf-theme-btn').removeClass('active');
      $(`.pf-theme-btn[data-theme="${s.theme || 'dark'}"]`).addClass('active');
    });
  });

  // Theme switcher
  $(document).on('click', '.pf-theme-btn', function () {
    const theme = $(this).data('theme');
    applyTheme(theme);
    state.theme = theme;
    $('.pf-theme-btn').removeClass('active');
    $(this).addClass('active');
  });

  // Images per page selection
  $(document).on('click', '.pf-count-btn', function () {
    state.limit = parseInt($(this).data('count'));
    $('.pf-count-btn').removeClass('active');
    $(this).addClass('active');
  });

  // Save settings
  $('#saveSettings').on('click', function () {
    const settings = {
      notifications_enabled: $('#notifSwitch').is(':checked') ? 'true' : 'false',
      gallery_columns: state.cols,
      theme: state.theme
    };

    $.ajax({
      url: '/api/settings',
      method: 'PUT',
      contentType: 'application/json',
      data: JSON.stringify(settings)
    })
    .done(function (res) {
      if (res.success) {
        toast('Settings saved!', 'success');
        $('#settingsModal').modal('hide');
        // Reload gallery if limit changed
        loadGallery(1);
      }
    })
    .fail(() => toast('Failed to save settings', 'error'));
  });

  /* ─── Notification toggle (quick navbar toggle) ──────────────────────────── */
  $notifToggle.on('click', function () {
    const isEnabled = $(this).hasClass('active');
    if (!isEnabled) {
      // Try to enable notifications via PWA module
      if (window.PicaFlowPWA) {
        window.PicaFlowPWA.requestNotificationPermission();
      }
    } else {
      // Disable
      if (window.PicaFlowPWA) {
        window.PicaFlowPWA.unsubscribeNotifications();
      }
    }
  });

  /* ─── Apply theme ─────────────────────────────────────────────────────────── */
  function applyTheme(theme) {
    $('html').attr('data-theme', theme);
    state.theme = theme;
  }

  /* ─── Expose notification UI update function ─────────────────────────────── */
  window.updateNotifUI = function (enabled) {
    if (enabled) {
      $notifToggle.addClass('active');
      $notifIcon.removeClass('bi-bell-slash').addClass('bi-bell-fill');
    } else {
      $notifToggle.removeClass('active');
      $notifIcon.removeClass('bi-bell-fill').addClass('bi-bell-slash');
    }
  };

  /* ─── Spin animation helper ──────────────────────────────────────────────── */
  $('<style>.spin-anim{animation:spinOnce .6s ease!important}</style>').appendTo('head');
  $('<style>@keyframes spinOnce{from{transform:rotate(0)}to{transform:rotate(360deg)}}</style>').appendTo('head');

  /* ─── Init ───────────────────────────────────────────────────────────────── */
  // Load saved theme
  $.get('/api/settings', function (res) {
    if (res.success) {
      applyTheme(res.settings.theme || 'dark');
      state.limit = parseInt(res.settings.gallery_columns) || 20;
    }
  });

  // Load initial gallery
  loadGallery(1);

});
