"""Regenerate the static gallery, chapter navigation and streaming reels."""
from collections import Counter
from html import escape
from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parent
SRC = ROOT / 'src'
DIST = ROOT / 'dist'
REELS = DIST / 'reels'
videos = json.loads((SRC / 'catalog.json').read_text())
if [v['number'] for v in videos] != list(range(len(videos))):
    raise ValueError('Keep the catalog in sequence, starting with Proof 00.')


def clock(seconds):
    return f'{seconds // 60}:{seconds % 60:02d}'


def media(v):
    return f"{v['slug']}/renders/{v['slug']}"


def segment(v):
    return 'title-00.ts' if v['number'] == 0 else f"style-{v['number']:02d}.ts"


def playlist(key, group):
    lines = ['#EXTM3U', '#EXT-X-VERSION:6', f"#EXT-X-TARGETDURATION:{max(v['seconds'] for v in group)}",
             f"#EXT-X-MEDIA-SEQUENCE:{group[0]['number']}", '#EXT-X-PLAYLIST-TYPE:VOD', '#EXT-X-INDEPENDENT-SEGMENTS']
    for i, v in enumerate(group):
        if i and v['number'] in (85, 113, 125):
            lines.append('#EXT-X-DISCONTINUITY')
        lines.extend([f"#EXTINF:{v['seconds']:.6f},", segment(v)])
    (REELS / f'{key}.m3u8').write_text('\n'.join(lines + ['#EXT-X-ENDLIST', '']))


def render(name, values):
    template = (SRC / name).read_text()
    result = re.sub(r'\{\{(\w+)\}\}', lambda m: str(values[m[1]]), template)
    (DIST / name).write_text(result)


def card(v, start):
    n, name = v['number'], escape(v['name'])
    slug, cat = escape(v['slug']), escape(v['category'])
    path = escape(media(v))
    return f'''  <article id="style-{n:02d}" class="card" data-cat="{cat}">
    <div class="vid" role="button" tabindex="0" aria-label="Play or pause {name}" aria-pressed="false"><video data-preview="reels/scene-{n:02d}.m3u8" data-original="https://raw.githubusercontent.com/FuFicFac/hyperframes-3d-style-atlas/d940c6dd108df0103ce42e12e3ecaadcddfb7cc6/{path}.mp4" poster="{path}.jpg" muted loop playsinline preload="none"></video><span class="badge">{n:02d}</span></div>
    <div class="meta"><div class="row"><span class="name">{name}</span><span class="id">{slug.split('-', 1)[1]}</span></div>
      <div class="cat">{cat}</div><p class="desc">{escape(v['description'])}</p><p class="topic">Demo: {escape(v['topic'])}</p>
      <p class="watch"><a href="reels.html?style={n}&amp;only=1" data-film="{n:02d} · {name}" aria-label="Play {name} with sound">▶ Play with sound</a><a href="reels.html?style={n}" data-film="{n:02d} · {name} in the full film">In the full film · {clock(start)}</a></p>
    </div></article>'''


cards, options = [], []
elapsed = 0
for video in videos:
    for path in (DIST / (media(video) + '.jpg'), REELS / segment(video)):
        if not path.is_file():
            raise FileNotFoundError(path)
    playlist(f"scene-{video['number']:02d}", [video])
    cards.append(card(video, elapsed))
    n = video['number']
    options.append(f'<option value="{n}" data-start="{elapsed}" data-seconds="{video["seconds"]}">{n:02d} · {escape(video["name"])}</option>')
    elapsed += video['seconds']

cuts = {}
tabs, tiles, fallbacks = [], [], []


def add_cut(key, group, title, image, url):
    first, last = group[0]['number'], group[-1]['number']
    interval = f'{first:02d}–{last:02d}'
    duration = clock(sum(v['seconds'] for v in group))
    file = f'reels/{key}.m3u8'
    cuts[key] = dict(first=first, last=last, playlist=file, poster=image)
    playlist(key, group)
    label = 'Full film' if key == 'all' else interval
    tabs.append(f'<a href="{url}" data-cut="{key}"><strong>{label}</strong><small>{duration}</small></a>')
    tiles.append(f'<a class="film-tile" href="{url}" data-film="{title} · {interval}" style="background-image:url({image})"><span><strong>{title}</strong><span>{interval} · {duration}</span></span></a>')
    fallbacks.append(f'<a href="{file}">{title} · {interval}</a>')


add_cut('all', videos, 'Full film', 'reel-opening.jpg', 'reels.html')
for index in range(0, len(videos), 25):
    group = videos[index:index + 25]
    first, last = group[0]['number'], group[-1]['number']
    key = f'{first:02d}-{last:02d}'
    add_cut(key, group, f'Reel {index // 25 + 1}', media(group[0]) + '.jpg', f'reels.html?cut={key}')

# Keep previously shared links playable with their original bounds.
for first, last, alias in [(71, 84, 'new'), (101, 112, '101-112')]:
    if last < len(videos):
        group = videos[first:last + 1]
        playlist(alias, group)
        cuts[f'{first}-{last}'] = dict(first=first, last=last, playlist=f'reels/{alias}.m3u8', poster=media(group[0]) + '.jpg')

counts = Counter(v['category'] for v in videos)
filters = [f'<button class="on" aria-pressed="true" data-cat="all">All ({len(videos)})</button>']
for cat, total in sorted(counts.items()):
    filters.append(f'<button aria-pressed="false" data-cat="{escape(cat)}">{escape(cat)} ({total})</button>')

render('index.html', dict(master_time=clock(elapsed), styles=len(videos)-1, count=len(videos),
                          cards='\n'.join(cards), tiles='\n'.join(tiles), filters=''.join(filters)))
render('reels.html', dict(tabs='\n'.join(tabs), options='\n'.join(options),
                          playlists=' · '.join(fallbacks), config=json.dumps(cuts)))
