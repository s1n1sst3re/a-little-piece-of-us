// Load both recordings only in response to a gesture. A <source> failure does
// not bubble to <audio> or <video>, so listen at the source as well.
export function mountVideo(detail, url) {
  const wrap = document.createElement('div');
  wrap.className = 'memory-video';
  const video = document.createElement('video');
  video.controls = true;
  video.playsInline = true;
  video.preload = 'none';
  video.hidden = true;
  video.setAttribute('aria-label', 'Видео с дня рождения');
  const source = document.createElement('source');
  source.type = 'video/mp4';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'memory-video-play';
  button.textContent = '▶ смотреть видео';
  button.setAttribute('aria-label', 'Загрузить и воспроизвести видео с дня рождения');
  const note = document.createElement('small');
  note.setAttribute('role', 'status');
  const caption = '23 августа 2026 · день рождения';
  note.textContent = caption;
  video.appendChild(source);
  button.addEventListener('click', () => {
    note.textContent = caption;
    video.hidden = false;
    button.hidden = true;
    source.src = url;
    video.load();
    video.play().catch(error => {
      if (error.name === 'NotAllowedError') note.textContent = 'Нажми ▶ на самом видео.';
    });
    video.focus({ preventScroll: true });
  });
  function failed() {
    if (!source.hasAttribute('src')) return;
    source.removeAttribute('src');
    video.hidden = true;
    note.textContent = 'Видео пока не удалось загрузить.';
    button.textContent = 'Повторить загрузку';
    button.setAttribute('aria-label', 'Повторить загрузку видео с дня рождения');
    button.hidden = false;
  }
  video.addEventListener('error', failed);
  source.addEventListener('error', failed);
  wrap.append(button, video, note);
  detail.appendChild(wrap);
}

export function mountArchiveMusic() {
  const audio = document.getElementById('archive-audio');
  const card = document.getElementById('music-player-card');
  const tonearm = card.querySelector('.mini-tonearm');
  const play = document.getElementById('music-play');
  const progress = document.getElementById('music-progress');
  const currentTime = document.getElementById('music-current-time');
  const duration = document.getElementById('music-duration');
  const status = document.getElementById('music-status');
  const volume = document.getElementById('music-volume');
  const volumeValue = document.getElementById('music-volume-value');
  const video = document.querySelector('#book-pages video');
  let needsReload = false;
  let visible = true;

  function formatTime(value) {
    if (!Number.isFinite(value) || value < 0) return '0:00';
    return Math.floor(value / 60) + ':' + String(Math.floor(value % 60)).padStart(2, '0');
  }
  function updateVolume() {
    if (!volume.getClientRects().length) return;
    const value = Number(volume.value);
    audio.volume = value;
    volumeValue.textContent = Math.round(value * 100) + '%';
    volume.setAttribute('aria-valuetext', volumeValue.textContent);
  }
  function updatePlaybackPosition() {
    const total = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    progress.disabled = !total || needsReload;
    progress.value = String(total ? Math.round(audio.currentTime / total * 1000) : 0);
    if (total && visible && !document.hidden) {
      tonearm.style.setProperty('--needle', (24 + 14 * audio.currentTime / total).toFixed(2) + 'deg');
    }
    currentTime.textContent = formatTime(audio.currentTime);
    duration.textContent = total ? formatTime(total) : '–:––';
    progress.setAttribute('aria-valuetext', currentTime.textContent + ' из ' + duration.textContent);
  }
  function updateDisc() {
    card.classList.toggle('in-sight', visible && !document.hidden);
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      updateDisc();
    }).observe(card);
  }
  updateDisc();
  function updateButton() {
    const playing = !audio.paused && !needsReload;
    card.classList.toggle('is-playing', playing && audio.readyState >= 2);
    play.textContent = playing ? 'Ⅱ' : audio.ended || needsReload ? '↻' : '▶';
    play.setAttribute('aria-label', playing ? 'Приостановить UFO LUV' : 'Воспроизвести UFO LUV');
  }
  function failed() {
    needsReload = true;
    status.textContent = 'Аудио недоступно. Нажми, чтобы повторить.';
    progress.disabled = true;
    updateButton();
  }

  play.addEventListener('click', () => {
    if (!audio.paused && !needsReload) {
      audio.pause();
      return;
    }
    if (needsReload) {
      needsReload = false;
      audio.load();
    }
    status.textContent = 'Загрузка…';
    audio.play().catch(error => {
      if (error.name !== 'AbortError') failed();
    });
    updateButton();
  });
  audio.addEventListener('playing', () => {
    video?.pause();
    status.textContent = 'Сейчас играет';
    updateButton();
  });
  audio.addEventListener('waiting', () => {
    if (!audio.paused && !needsReload) status.textContent = 'Загрузка…';
    card.classList.remove('is-playing');
  });
  audio.addEventListener('pause', () => {
    if (!audio.ended && !needsReload) status.textContent = 'На паузе';
    updateButton();
  });
  audio.addEventListener('ended', () => {
    status.textContent = 'Композиция завершена';
    updateButton();
  });
  audio.addEventListener('error', failed);
  audio.querySelector('source').addEventListener('error', failed);
  for (const type of ['loadedmetadata','durationchange','timeupdate','seeked']) {
    audio.addEventListener(type, updatePlaybackPosition);
  }
  progress.addEventListener('input', () => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = Number(progress.value) / 1000 * audio.duration;
      updatePlaybackPosition();
    }
  });
  video?.addEventListener('play', () => audio.pause());
  volume.addEventListener('input', updateVolume);
  // The letter initially keeps this section out of layout. The desktop volume
  // must be applied when the control first appears, not just at startup.
  new ResizeObserver(updateVolume).observe(volume);
  updatePlaybackPosition();
  document.addEventListener('visibilitychange', updateDisc);
  window.addEventListener('pagehide', () => {
    audio.pause();
    video?.pause();
  });
}
