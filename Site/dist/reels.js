(() => {
  const player = document.querySelector('#reel');
  const selector = document.querySelector('#jump');
  const status = document.querySelector('#player-error');
  const current = document.querySelector('#current-style');
  const params = new URLSearchParams(location.search);
  const cuts = JSON.parse(document.querySelector('#reel-data').textContent);
  const key = params.get('cut') || 'all';
  const cut = Object.hasOwn(cuts, key) ? cuts[key] : cuts.all;
  if (params.get('embed') === '1') document.documentElement.classList.add('embed');
  for (const link of document.querySelectorAll('[data-cut]')) {
    if (cuts[link.dataset.cut] === cut) link.setAttribute('aria-current', 'true');
  }
  for (const option of [...selector.options]) {
    if (+option.value < cut.first || +option.value > cut.last) option.remove();
  }
  const offset = Number(selector.options[0].dataset.start);
  const chapters = [...selector.options].map(option => ({
    number: Number(option.value), name: option.textContent,
    start: Number(option.dataset.start) - offset, seconds: Number(option.dataset.seconds)
  }));
  player.poster = cut.poster;
  player.setAttribute('aria-label', 'Numbered film, ' + chapters[0].name + ' through ' + chapters.at(-1).name);
  const raw = params.get('style');
  const requested = raw !== null && /^\d+$/.test(raw) ? chapters.find(c => c.number === Number(raw)) : null;
  const initial = requested || chapters[0];
  let pending = initial.start;
  let stop = requested && params.get('only') === '1' ? requested.start + requested.seconds : null;
  function describe(chapter) {
    selector.value = chapter.number;
    current.textContent = chapter.name;
  }
  function message(...parts) {
    status.replaceChildren(...parts);
    status.hidden = false;
  }
  function fallback() {
    const link = document.createElement('a');
    link.href = cut.playlist;
    link.textContent = 'Open the playlist in a media player';
    message('The reel could not load. ', link, '.');
  }
  if (raw !== null && !requested) message('This reel starts at ' + initial.name + '.');
  describe(initial);

  function seek() {
    if (pending === null || player.readyState < 1) return;
    player.currentTime = pending;
    pending = null;
  }
  selector.addEventListener('change', () => {
    const chapter = chapters[selector.selectedIndex];
    stop = null;
    status.hidden = true;
    pending = chapter.start;
    describe(chapter);
    seek();
    const url = new URL(location.href);
    url.searchParams.set('style', chapter.number);
    url.searchParams.delete('only');
    url.searchParams.delete('autoplay');
    history.replaceState(null, '', url);
  });
  player.addEventListener('loadedmetadata', () => {
    seek();
    if (params.get('autoplay') === '1') player.play().catch(() => {});
  });
  player.addEventListener('timeupdate', () => {
    if (pending !== null || player.seeking) return;
    if (stop !== null && player.currentTime >= stop - 0.04) {
      player.pause();
      const end = stop;
      stop = null;
      player.currentTime = end - 0.05;
      message('End of scene. Press play to continue.');
      return;
    }
    const chapter = chapters.findLast(c => c.start <= player.currentTime);
    describe(chapter || chapters[0]);
  });
  player.addEventListener('error', fallback);
  if (player.canPlayType('application/vnd.apple.mpegurl')) {
    player.src = cut.playlist;
  } else if (window.Hls && Hls.isSupported()) {
    const hls = new Hls({ maxBufferLength: 30, startPosition: initial.start });
    hls.on(Hls.Events.ERROR, (_, error) => { if (error.fatal) fallback(); });
    hls.loadSource(cut.playlist);
    hls.attachMedia(player);
  } else {
    fallback();
  }
})();
