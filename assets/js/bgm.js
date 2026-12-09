/* =========================================================================
   全站背景音乐（唱片首页之外的所有页面都由这里控制）
   - 默认同一首 assets/audio/record.mp3，跨页面不中断
   - sessionStorage：
       global_bgm_playing  是否应该继续播放（1 / 0）
       global_bgm_src      当前音乐文件
       global_bgm_time     播放进度（秒）
   - 进入新页面时：同一首歌 → 从记录的进度继续；不同歌 → 从头开始
   - 每 1 秒、pagehide、页面隐藏时写入进度；页面重新可见时补播
   - 末页（data-own="1"）：停掉共享歌，换成自己的生日歌并循环
   ========================================================================= */
(function () {
  'use strict';

  var audio = document.getElementById('bgm') || document.getElementById('audio');
  if (!audio) return;

  var btn = document.getElementById('musicBtn');
  var SRC_KEY = 'global_bgm_src';
  var ON_KEY = 'global_bgm_playing';
  var TIME_KEY = 'global_bgm_time';

  /* data-own="1"：本页用自己的音乐（最后一页） */
  var own = audio.getAttribute('data-own') === '1';
  var thisSrc = audio.getAttribute('src') || '';

  var wanted = false;
  var restored = false;
  var savedTime = 0;

  function read(key) {
    try { return sessionStorage.getItem(key); } catch (e) { return null; }
  }
  function write(key, val) {
    try { sessionStorage.setItem(key, val); } catch (e) {}
  }

  function setUI(on) {
    if (!btn) return;
    btn.classList.toggle('playing', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  /* 记录：当前歌、进度、是否继续播 */
  function save() {
    write(SRC_KEY, thisSrc);
    if (restored) write(TIME_KEY, String(audio.currentTime || 0));
    write(ON_KEY, wanted ? '1' : '0');
  }

  function play() {
    if (!wanted || !audio.paused) return;
    var p;
    try {
      p = audio.play();
    } catch (e) {
      setUI(false);
      return;
    }
    if (p && typeof p.then === 'function') {
      p.then(function () {
        setUI(true);
      }).catch(function () {
        /* 被浏览器拦截：等首次触摸 / 点击再补播 */
        setUI(false);
      });
    } else {
      setUI(true);
    }
  }

  /* 恢复到上次进度（同一首歌才恢复） */
  function restoreTime() {
    var d = audio.duration;
    if (isFinite(d) && d > 0 && savedTime > 0) {
      try { audio.currentTime = savedTime % d; } catch (e) {}
    }
    restored = true;
  }

  audio.loop = true;              /* 一首歌播完自动从头循环 */
  if (!own) audio.volume = 0.5;

  var storedSrc = read(SRC_KEY);

  /* 播放被拦截时：首次触摸 / 点击补播（仍从记录的进度继续） */
  function unlock() {
    if (wanted && audio.paused) play();
    document.removeEventListener('touchstart', unlock);
    document.removeEventListener('click', unlock);
  }
  document.addEventListener('touchstart', unlock, { passive: true });
  document.addEventListener('click', unlock);

  if (own) {
    /* ---------------- 最后一页：换歌 ---------------- */
    if (storedSrc && storedSrc !== thisSrc) {
      /* 从共享歌切过来：从头开始播自己的歌 */
      savedTime = 0;
    } else {
      /* 刷新末页：接着上次进度 */
      savedTime = parseFloat(read(TIME_KEY) || '0') || 0;
    }
    wanted = true;
    write(SRC_KEY, thisSrc);
    write(ON_KEY, '1');
    setUI(false);
  } else {
    /* ---------------- 其余页面：续播同一首 ---------------- */
    if (storedSrc && storedSrc !== thisSrc) {
      /* 换了歌（例如从末页返回）：本页从头开始，不自动播放 */
      wanted = false;
      savedTime = 0;
    } else {
      wanted = read(ON_KEY) === '1';
      savedTime = parseFloat(read(TIME_KEY) || '0') || 0;
    }
    write(SRC_KEY, thisSrc);
    setUI(wanted);
  }

  /* 状态确定后：先恢复进度，再尝试自动播放 */
  function begin() {
    restoreTime();
    play();
  }
  if (audio.readyState >= 1) {
    begin();
  } else {
    audio.addEventListener('loadedmetadata', begin, { once: true });
  }

  setInterval(save, 1000);
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      save();
    } else if (wanted && audio.paused) {
      /* 从后台 / 息屏回来：尽量接着放 */
      play();
    }
  });

  /* 右上角开关：只控制当前页 */
  if (btn) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (audio.paused) {
        wanted = true;
        play();
      } else {
        wanted = false;
        audio.pause();
        setUI(false);
      }
      save();
    });
  }

  audio.addEventListener('play', function () { setUI(true); });
  audio.addEventListener('pause', function () { setUI(false); });
})();
