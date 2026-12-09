/* ============================================================
   私人唱片 · 互动逻辑
   1) 点击按钮：唱针落下 → 唱片起转 → 音乐淡入
   2) 再次点击：唱片减速停转 → 音乐淡出
   3) 背景音乐与关卡页共用同一首，跨页接着播放
   ============================================================ */
(function () {
  'use strict';

  var audio = document.getElementById('audio');
  var btn = document.getElementById('needleBtn');
  var btnLabel = document.getElementById('btnLabel');
  var stage = document.querySelector('.stage');
  var disc = document.getElementById('disc');
  var wall = document.getElementById('photoWall');
  var pageFade = document.getElementById('pageFade');

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  var TARGET_VOLUME = 0.5;    // 目标音量（与关卡页一致，跨页不突兀）
  var DEG_PER_SEC = 90;       // 4 秒一圈
  var DECEL = 200;            // 停转减速度（deg/s²）

  var isPlaying = false;
  var angle = 0;              // 当前唱片角度
  var velocity = 0;           // 当前角速度
  var rafId = null;
  var lastTime = 0;
  var fadeId = null;
  var timers = [];

  /* ---------------- 跨页音乐状态（与关卡页共用） ----------------
     全站默认同一首 record.mp3，记录在一组 global_* 键里，
     跳页后接着播放；最后一页由 bgm.js 换成生日歌。 */
  var SRC_KEY = 'global_bgm_src';
  var ON_KEY = 'global_bgm_playing';
  var TIME_KEY = 'global_bgm_time';
  var THIS_SRC = 'assets/audio/record.mp3';

  var musicWanted = false;
  var timeRestored = false;
  var savedTime = 0;
  try {
    var storedSrc = sessionStorage.getItem(SRC_KEY);
    if (storedSrc && storedSrc !== THIS_SRC) {
      /* 从末页（另一首歌）返回：本页重新开始，等用户放下唱针 */
      musicWanted = false;
      savedTime = 0;
    } else {
      musicWanted = sessionStorage.getItem(ON_KEY) === '1';
      savedTime = parseFloat(sessionStorage.getItem(TIME_KEY) || '0') || 0;
    }
    sessionStorage.setItem(SRC_KEY, THIS_SRC);
  } catch (e) {}

  /* ---------------- 唱片旋转（只用 transform: rotate） ---------------- */
  function tick(now) {
    if (!lastTime) lastTime = now;
    var dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    if (isPlaying) {
      velocity = DEG_PER_SEC;
    } else {
      velocity = Math.max(0, velocity - DECEL * dt);
    }

    angle = (angle + velocity * dt) % 360;
    disc.style.transform = 'rotate(' + angle.toFixed(2) + 'deg)';

    if (isPlaying || velocity > 0) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = null;
      lastTime = 0;
    }
  }

  function startSpin() {
    if (reduceMotion.matches || rafId !== null) return;
    lastTime = 0;
    rafId = requestAnimationFrame(tick);
  }

  /* ---------------- 音量淡入淡出 ---------------- */
  function fadeVolume(target, duration, done) {
    if (fadeId !== null) cancelAnimationFrame(fadeId);
    var start = audio.volume;
    var startTime = performance.now();

    function step(now) {
      var p = Math.min((now - startTime) / duration, 1);
      audio.volume = Math.max(0, Math.min(1, start + (target - start) * p));
      if (p < 1) {
        fadeId = requestAnimationFrame(step);
      } else {
        fadeId = null;
        if (done) done();
      }
    }
    fadeId = requestAnimationFrame(step);
  }

  function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
  }

  /* ---------------- 跨页音乐：保存 / 恢复 ---------------- */
  function saveMusic() {
    try {
      sessionStorage.setItem(SRC_KEY, THIS_SRC);
      if (timeRestored) sessionStorage.setItem(TIME_KEY, String(audio.currentTime || 0));
      sessionStorage.setItem(ON_KEY, musicWanted ? '1' : '0');
    } catch (e) {}
  }

  function setPlayingUI(on) {
    isPlaying = on;
    stage.classList.toggle('is-playing', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btnLabel.textContent = on ? '抬起唱针' : '放下唱针';
  }

  function tryPlay() {
    if (!musicWanted || !audio.paused) return;
    var played = audio.play();
    if (played && typeof played.catch === 'function') {
      played.catch(function () {
        // 被浏览器拦截时保留画面，等下一次点击再补
      });
    }
  }

  /* 从关卡页回来：恢复上次的播放位置并尝试接着放 */
  function resumeFromSaved() {
    if (savedTime > 0 && isFinite(audio.duration) && audio.duration > 0) {
      try { audio.currentTime = savedTime % audio.duration; } catch (e) {}
    }
    timeRestored = true;
    if (musicWanted) {
      audio.volume = TARGET_VOLUME;
      tryPlay();
    }
  }

  /* ---------------- 放下唱针 ---------------- */
  function putNeedle() {
    musicWanted = true;
    setPlayingUI(true);
    clearTimers();
    saveMusic();

    // 0.3s 后唱片开始匀速旋转
    timers.push(setTimeout(startSpin, 300));

    // 0.4s 后音乐开始播放，1.2s 内音量 0 → 目标音量
    timers.push(setTimeout(function () {
      if (!isPlaying) return;
      audio.volume = 0;
      var played = audio.play();
      if (played && typeof played.catch === 'function') {
        played.catch(function () {
          // 音频缺失或被浏览器拦截时，保留视觉动画
          console.warn('音频未能播放，请检查 assets/audio/record.mp3');
        });
      }
      fadeVolume(TARGET_VOLUME, 1200);
    }, 400));

    // 放下唱针 20 秒后：先淡出 0.6s 到浅粉空白，再进入相册页（中途抬起唱针即取消）
    timers.push(setTimeout(function () {
      if (!isPlaying) return;
      saveMusic();
      pageFade.classList.add('on');
      setTimeout(function () {
        location.href = '四季时钟.html';
      }, 620);
    }, 20000));
  }

  /* ---------------- 抬起唱针 ---------------- */
  function liftNeedle() {
    musicWanted = false;
    setPlayingUI(false);
    clearTimers();
    saveMusic();

    // 音乐 800ms 淡出后暂停
    fadeVolume(0, 800, function () {
      if (!isPlaying) {
        audio.pause();
        audio.volume = TARGET_VOLUME; // 下次播放重新从 0 淡入
      }
    });
  }

  btn.addEventListener('click', function () {
    if (isPlaying) {
      liftNeedle();
    } else {
      putNeedle();
    }
  });

  /* ---------------- 照片墙视差（桌面端，位移 ≤ 8px） ---------------- */
  var canParallax =
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !reduceMotion.matches &&
    window.innerWidth > 900;

  if (canParallax) {
    var MAX = 8;
    window.addEventListener('pointermove', function (e) {
      var dx = (e.clientX / window.innerWidth - 0.5) * 2;
      var dy = (e.clientY / window.innerHeight - 0.5) * 2;
      wall.style.transform =
        'translate3d(' + (-dx * MAX).toFixed(2) + 'px, ' + (-dy * MAX).toFixed(2) + 'px, 0)';
    }, { passive: true });
  }

  /* ---------------- 初始化：接着上次的播放状态 ---------------- */
  if (musicWanted) {
    setPlayingUI(true);
    startSpin();
  }

  if (audio.readyState >= 1) {
    resumeFromSaved();
  } else {
    audio.addEventListener('loadedmetadata', resumeFromSaved, { once: true });
  }

  /* 手机自动播放常被拦截：首次点击 / 触摸时再补一次，保证跨页不断 */
  function unlockMusicOnce() {
    if (musicWanted && audio.paused) {
      audio.volume = TARGET_VOLUME;
      tryPlay();
    }
    document.removeEventListener('touchend', unlockMusicOnce);
    document.removeEventListener('click', unlockMusicOnce);
  }
  document.addEventListener('touchend', unlockMusicOnce, { passive: true });
  document.addEventListener('click', unlockMusicOnce);

  setInterval(saveMusic, 1000);
  window.addEventListener('pagehide', saveMusic);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) saveMusic();
  });

  // 音频加载失败时给出提示，不影响页面其余部分
  audio.addEventListener('error', function () {
    console.warn('未找到音频文件 assets/audio/record.mp3');
  });
})();
