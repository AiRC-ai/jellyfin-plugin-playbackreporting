/*
Copyright(C) 2018

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program. If not, see<http://www.gnu.org/licenses/>.
*/

const tabs = [
    ['user_report', 'Users', 'User Report'],
    ['user_playback_report', 'Playback', 'Playback'],
    ['breakdown_report', 'Breakdown', 'Breakdown'],
    ['hourly_usage_report', 'Usage', 'Usage'],
    ['duration_histogram_report', 'Duration', 'Session duration'],
    ['custom_query', 'Query'],
    ['playback_report_settings', 'Settings']
];
const groups = [
    ['UserId/BreakdownReport', 'User'],
    ['MoviesReport', 'Movie'],
    ['GetTvShowsReport', 'TV show'],
    ['ItemType/BreakdownReport', 'Media type'],
    ['PlaybackMethod/BreakdownReport', 'Playback method'],
    ['ClientName/BreakdownReport', 'Client'],
    ['DeviceName/BreakdownReport', 'Device']
];
const colors = [
    '#32c3eb',
    '#a695f5',
    '#41cfb3',
    '#f1b76d',
    '#ef8598',
    '#6da6fa',
    '#cee986',
    '#ed9ecc',
    '#f18b5d',
    '#b0beca'
];
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmt = (options) => new Intl.DateTimeFormat(undefined, options);
const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const shortDay = fmt({ month: 'short', day: 'numeric' });
const shortTime = fmt({ hour: 'numeric', minute: '2-digit' });
const clock = fmt({ hour: 'numeric', minute: '2-digit', second: '2-digit' });
function localDate(date = new Date()) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
function zoneParams(day) {
    return { timeZoneId: timezone(), timezoneOffset: -new Date(day + 'T12:00:00').getTimezoneOffset() / 60 };
}
function dayName(day) {
    return shortDay.format(new Date(day + 'T12:00:00'));
}
const parseTime = (value) => Date.parse(String(value).replace(/(\.\d{3})\d+(?=Z|[+-])/, '$1'));
const id = (s) =>
    String(s || '')
        .replaceAll('-', '')
        .toLowerCase();
function pad(n) {
    return String(n).padStart(2, '0');
}
const sum = (values) => values.reduce((s, n) => s + n, 0);
const scaleMax = (vals) => vals.reduce((v, n) => Math.max(n, v), 0);
const nfmt = (n) => Number(n).toLocaleString();
const hr = (n) => `${n % 12 || 12} ${n < 12 ? 'AM' : 'PM'}`;
const secs = (t) => Math.max(0, Math.floor((Number(t) || 0) / 10000000));
function duration(value, precise = false) {
    const n = Math.max(0, Math.round(Number(value) || 0));
    const h = Math.floor(n / 3600),
        m = Math.floor(n / 60) % 60,
        s = n % 60;
    return [h && `${h}h`, m && `${m}m`, ((!h && !m) || (precise && s)) && `${s}s`].filter(Boolean).join(' ');
}
function position(n) {
    return (n >= 3600 ? `${Math.floor(n / 3600)}:` : '') + `${pad(Math.floor(n / 60) % 60)}:${pad(n % 60)}`;
}
function ago(t, now) {
    const mins = Math.max(0, Math.floor((now - t) / 60000));
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    if (mins < 1440) return `${Math.floor(mins / 60)}h ${mins % 60}m ago`;
    return `${shortDay.format(t)}, ${shortTime.format(t)}`;
}
function el(tag, cls, ...children) {
    const item = document.createElement(tag);
    if (cls) item.className = cls;
    for (const child of children) if (child !== undefined && child !== null && child !== false) item.append(child);
    return item;
}
const div = (c, ...v) => el('div', c, ...v);
const text = (c, ...v) => el('span', c, ...v);
function button(cls, label, run, description) {
    const b = el('button', cls, label);
    b.type = 'button';
    if (run) b.addEventListener('click', run);
    if (description) {
        b.setAttribute('aria-label', description);
        b.title = description;
    }
    return b;
}
function select(name, options, value) {
    const s = el('select', '');
    s.setAttribute('aria-label', name);
    for (const [v, label] of options) s.add(new Option(label, String(v)));
    s.value = String(value);
    return s;
}
const field = (name, input) => el('label', 'ar-field', text('', name), input);
const dot = (color) => {
    const n = text('ar-dot');
    n.style.backgroundColor = color;
    return n;
};
const panel = (title, ...items) => el('section', 'ar-panel', el('h3', '', title), ...items);
const empty = (message = 'No plays in this period.') => div('ar-empty', message);
const metric = (title, v) => div('', text('ar-dim', title), el('strong', '', v));
const summary = (...v) => div('ar-summary', ...v);
const chartColor = (index) => colors[index % colors.length];
function setProgress(element, fraction) {
    const fill = text('');
    fill.style.width = `${100 * Math.max(0, Math.min(fraction, 1))}%`;
    element.append(fill);
    return element;
}

// Jellyfin supplies authentication through its normal ApiClient. No session
// credentials, activity data, report filters or account IDs go in local storage.
function get(path, params = {}) {
    const api = window.ApiClient;
    return api.ajax({
        type: 'GET',
        url: api.getUrl(path, { ...params, stamp: Date.now() }),
        dataType: 'json',
        timeout: 15000
    });
}
const report = (path, params) => get('user_usage_stats/' + path, params);
const optional = (promise) => promise.catch(() => null);
function titleFor(item) {
    const no =
        item.IndexNumber && item.ParentIndexNumber != null ? `S${item.ParentIndexNumber} E${item.IndexNumber}` : '';
    return [item.SeriesName, no, item.Name].filter(Boolean).join(' · ') || 'Playback';
}
// Only return a connection category. A loopback endpoint may be a reverse
// proxy; it is not evidence that a stream is being watched on the LAN.
function connectionLabel(endpoint) {
    const address = String(endpoint || '')
        .trim()
        .toLowerCase()
        .replace(/^\[([^\]]+)\](?::\d+)?$/, '$1')
        .replace(/^::ffff:/, '')
        .replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, '$1');
    if (!address) return 'Unknown network';
    if (address === '::1' || address === 'localhost' || /^127\./.test(address)) return 'Proxy / loopback';
    if (/^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|169\.254\.)/.test(address)) return 'Private IPv4';
    if (/^\d+\.\d+\.\d+\.\d+$/.test(address)) return 'Remote IPv4';
    if (address.includes(':'))
        return /^(f[cd][\da-f]{2}|fe[89ab][\da-f]):/.test(address) ? 'Private IPv6' : 'Remote IPv6';
    return 'Unknown network';
}
const codecNames = {
    hevc: 'HEVC',
    h265: 'HEVC',
    h264: 'H.264',
    avc: 'H.264',
    ac3: 'AC-3',
    eac3: 'E-AC-3',
    truehd: 'TrueHD',
    subrip: 'SRT',
    hdmv_pgs_subtitle: 'PGS'
};
const accelerationNames = {
    nvenc: 'NVENC',
    qsv: 'Quick Sync',
    vaapi: 'VA-API',
    videotoolbox: 'VideoToolbox',
    amf: 'AMF',
    v4l2m2m: 'V4L2',
    rkmpp: 'RKMPP'
};
function codec(name) {
    const key = String(name || '').toLowerCase();
    return codecNames[key] || key.toUpperCase() || 'Unknown';
}
function rate(value) {
    return value > 0
        ? value < 1000000
            ? `${Math.round(value / 1000)} kbps`
            : `${(value / 1000000).toFixed(2)} Mbps`
        : '';
}
function channels(count) {
    return { 1: 'Mono', 2: 'Stereo', 6: '5.1', 8: '7.1' }[count] || (count ? `${count} ch` : '');
}
function resolution(width, height) {
    return width && height ? `${width}×${height}` : height ? `${height}p` : '';
}
function signal(video) {
    const tags = {
        DOVIWithHDR10Plus: 'Dolby Vision / HDR10+',
        DOVIWithHDR10: 'Dolby Vision / HDR10',
        DOVI: 'Dolby Vision',
        HDR10Plus: 'HDR10+'
    };
    const type = video?.VideoRangeType;
    return tags[type] || (type && type !== 'Unknown' ? type : video?.VideoRange === 'Unknown' ? '' : video?.VideoRange);
}
const joinInfo = (...bits) => bits.filter(Boolean).join(' · ');
function pipeline(session, job) {
    const item = session.NowPlayingItem,
        play = session.PlayState || {};
    const source = item.MediaSources?.find((v) => id(v.Id) === id(play.MediaSourceId)) || item;
    const streams = source.MediaStreams || [];
    const pick = (kind, index) => {
        const tracks = streams.filter((t) => t.Type === kind && !t.IsExternal && !t.IsAttachedPicture);
        if (index != null && index >= 0) return streams.find((t) => t.Type === kind && t.Index === index);
        return tracks.find((t) => t.IsDefault) || tracks[0];
    };
    const video = pick('Video'),
        audio = pick('Audio', play.AudioStreamIndex);
    const sub =
        play.SubtitleStreamIndex >= 0 && play.SubtitleStreamIndex != null
            ? pick('Subtitle', play.SubtitleStreamIndex)
            : null;
    const tx = play.PlayMethod === 'DirectPlay' ? null : session.TranscodingInfo;
    const direct = play.PlayMethod === 'DirectPlay',
        remux = !!tx && tx.IsVideoDirect && tx.IsAudioDirect;
    const videoCopy = direct || tx?.IsVideoDirect === true;
    const audioCopy = direct || tx?.IsAudioDirect === true;
    const network = joinInfo(job?.connection || connectionLabel(session.RemoteEndPoint), job?.protocol);
    if (!tx) job = null;
    // An audio-only remux cannot claim a video encoder, even if an earlier
    // session check-in still contains hardware metadata.
    const deviceVerified = !videoCopy && Number.isInteger(job?.gpuIndex) && job.gpuIndex >= 0;
    const hardware = String(tx?.HardwareAccelerationType || '').toLowerCase();
    const encoder = String(job?.videoEncoder || '').toLowerCase();
    const engine = encoder.endsWith('_nvenc')
        ? 'NVENC'
        : encoder.endsWith('_qsv')
          ? 'Quick Sync'
          : encoder.endsWith('_vaapi')
            ? 'VA-API'
            : accelerationNames[hardware];
    const videoMode = videoCopy
        ? 'Copy'
        : !tx
          ? 'Unknown'
          : /^(libx26[45]|libsvtav1|libvpx|mpeg[24]video)/.test(encoder)
            ? 'SW · CPU'
            : engine
              ? `HW · ${engine}`
              : hardware === 'none'
                ? 'SW · CPU'
                : 'Unconfirmed';
    const audioMode = audioCopy ? 'Copy' : tx?.AudioCodec ? 'SW · CPU' : 'Unknown';
    const method = direct
        ? 'Direct play'
        : remux
          ? 'Remux'
          : tx && videoCopy && !audioCopy
            ? 'Audio transcode'
            : tx || play.PlayMethod === 'Transcode'
              ? 'Transcode'
              : play.PlayMethod === 'DirectStream'
                ? 'Direct stream'
                : 'Playback';
    const gpu = deviceVerified ? `GPU ${job.gpuIndex}` : null;
    const model = job?.gpuName?.replace(/-PCIE-/i, ' · ').replace(/^Tesla /, '');
    const inputVideo = joinInfo(
        resolution(video?.Width || source.Width || item.Width, video?.Height || source.Height || item.Height),
        codec(video?.Codec),
        signal(video)
    );
    const outputVideo = videoCopy
        ? 'Unchanged'
        : tx?.VideoCodec
          ? joinInfo(resolution(tx.Width, tx.Height), codec(tx.VideoCodec), job?.outputSdr ? 'SDR' : null)
          : 'Not reported';
    const inputAudio = joinInfo(codec(audio?.Codec), audio?.ChannelLayout || channels(audio?.Channels));
    const outputAudio = audioCopy
        ? 'Unchanged'
        : tx?.AudioCodec
          ? joinInfo(codec(tx.AudioCodec), channels(tx.AudioChannels))
          : 'Not reported';
    const reasons = Array.isArray(tx?.TranscodeReasons) ? tx.TranscodeReasons : [];
    const target = rate(tx?.Bitrate);
    const delivered = direct && !target ? rate(source.Bitrate || (video?.BitRate || 0) + (audio?.BitRate || 0)) : '';
    const more = [
        ['Client', joinInfo(session.Client, session.ApplicationVersion)],
        [
            'Container',
            joinInfo(
                [source.Container?.split(',')[0]?.toUpperCase(), tx?.Container?.toUpperCase()]
                    .filter(Boolean)
                    .join(' → '),
                job?.hls ? 'HLS' : null
            )
        ],
        [
            'Source',
            joinInfo(
                video?.BitDepth ? `${video.BitDepth}-bit` : null,
                video?.AverageFrameRate ? `${Number(video.AverageFrameRate.toFixed(2))} fps` : null,
                rate(video?.BitRate),
                audio?.BitRate ? `${rate(audio.BitRate)} audio` : null
            )
        ],
        [
            'Video decode',
            videoCopy
                ? null
                : job?.decoder === 'cuda'
                  ? 'HW · CUDA / NVDEC'
                  : job?.decoder === 'software'
                    ? 'SW · CPU'
                    : null
        ],
        ['Video encode', !videoCopy && job?.videoEncoder && job.videoEncoder !== 'copy' ? job.videoEncoder : null],
        ['Audio encode', !audioCopy && job?.audioEncoder && job.audioEncoder !== 'copy' ? job.audioEncoder : null],
        ['Processing', !videoCopy && job?.toneMapped ? 'HDR tone mapping' : null],
        ['Subtitles', sub ? joinInfo(codec(sub.Codec), sub.Language) : play.SubtitleStreamIndex === -1 ? 'Off' : null],
        [
            'Encoder',
            joinInfo(
                tx?.Framerate > 0 ? `${Math.round(tx.Framerate)} fps` : null,
                tx?.CompletionPercentage != null
                    ? `${Math.min(100, Math.round(tx.CompletionPercentage))}% encoded`
                    : null
            )
        ],
        [
            'Reason',
            reasons
                .filter((r) => r && r !== 'None')
                .map((r) =>
                    String(r)
                        .replace(/([a-z])([A-Z])/g, '$1 $2')
                        .replace(/Not Supported/g, 'unsupported')
                )
                .join(', ')
        ]
    ];
    return {
        method,
        connection: network,
        target,
        delivered,
        video: video || tx?.VideoCodec ? [inputVideo, outputVideo, videoMode] : null,
        audio: audio || tx?.AudioCodec ? [inputAudio, outputAudio, audioMode] : null,
        gpu: gpu ? joinInfo(gpu, model) : null,
        missingGpu: !gpu && !videoCopy && videoMode.startsWith('HW'),
        more: more.filter((pair) => pair[1])
    };
}
function streamPanel(stream, expanded) {
    const d = stream.technical;
    const wrap = div(
        'ar-stream',
        div('ar-link', el('strong', '', d.method), text('', d.connection)),
        (d.target || d.delivered) &&
            div(
                'ar-target',
                text('', d.target ? 'Output bitrate' : 'Source bitrate'),
                el('strong', '', d.target || d.delivered)
            )
    );
    for (const [name, track] of [
        ['Video', d.video],
        ['Audio', d.audio]
    ]) {
        if (!track) continue;
        const [from, to, mode] = track;
        const label = mode.startsWith('HW') ? 'ar-hw' : mode.startsWith('SW') ? 'ar-sw' : '';
        wrap.append(
            div(
                'ar-track-row',
                div('ar-link', el('strong', '', name), text('ar-mode ' + label, mode)),
                div('ar-source', from),
                to !== 'Unchanged' && div('ar-output-format', text('ar-arrow', '→'), text('', to))
            )
        );
    }
    if (d.gpu) wrap.append(div('ar-gpu', d.gpu));
    else if (d.missingGpu) wrap.append(div('ar-unknown', 'No active GPU verified'));
    const details = el('details', 'ar-stream-more', el('summary', '', 'Stream details'));
    const facts = el('dl', '');
    for (const [k, v] of d.more) facts.append(el('dt', '', k), el('dd', '', v));
    details.append(facts);
    details.open = expanded.has(stream.key);
    details.addEventListener('toggle', () => {
        if (!details.isConnected) return;
        if (details.open) expanded.add(stream.key);
        else expanded.delete(stream.key);
    });
    wrap.append(details);
    return wrap;
}
async function jobFacts(sessions) {
    const lookup = new Map();
    if (!sessions.some((s) => s.NowPlayingItem)) return lookup;
    const facts = await optional(report('stream_details'));
    if (!Array.isArray(facts)) return lookup;
    for (const entry of facts) {
        if (!entry.sessionId || !entry.itemId) continue;
        lookup.set(entry.sessionId + ':' + id(entry.itemId), {
            connection: entry.connection,
            protocol: entry.protocol,
            ...entry.encoder
        });
    }
    return lookup;
}

function stoppedAt(events, user, started, item) {
    // Legacy rows were timestamped when the 20-second qualification timer fired.
    // Show a stop only when an actual matching start and stop are available.
    if (!item) return null;
    const relevant = events.filter(
        (e) => id(e.UserId) === user && id(e.ItemId) === id(item) && /^(Video|Audio)Playback(Stopped)?$/.test(e.Type)
    );
    const match =
        relevant.find((e) => !e.Type.endsWith('Stopped') && Math.abs(started - parseTime(e.Date)) < 3000) ??
        relevant.find((e) => !e.Type.endsWith('Stopped') && Math.abs(started - parseTime(e.Date) - 20000) < 5000);
    if (!match) return null;
    const next = relevant.filter((e) => parseTime(e.Date) > parseTime(match.Date)).pop();
    return next?.Type === match.Type + 'Stopped' ? parseTime(next.Date) : null;
}
async function users(q, live) {
    const [data, profiles, sessions, history] = await Promise.all([
        report('user_activity', q),
        report('user_list'),
        live ? optional(get('Sessions', { activeWithinSeconds: 150 })) : [],
        live
            ? optional(
                  get('System/ActivityLog/Entries', {
                      hasUserId: true,
                      minDate: new Date(Date.now() - 86400000).toISOString(),
                      limit: 128
                  })
              )
            : null
    ]);
    const allowed = new Map(profiles.filter((x) => !x.in_list).map((x) => [id(x.id), x.name]));
    const ignored = new Set(profiles.filter((x) => x.in_list).map((x) => id(x.id)));
    const facts = await jobFacts(sessions || []);
    const now = Date.now();
    const rows = new Map();
    for (const row of data) {
        const user = id(row.user_id);
        if (ignored.has(user)) continue;
        const start = parseTime(row.latest_date);
        const stop = stoppedAt(history?.Items || [], user, start, row.item_id);
        rows.set(user, {
            user,
            name: row.user_name,
            picture: row.has_image,
            count: row.total_count,
            seconds: row.total_time,
            title: row.item_name,
            device: row.client_name,
            start,
            stop,
            active: []
        });
    }
    for (const s of sessions || []) {
        const user = id(s.UserId),
            item = s.NowPlayingItem,
            check = parseTime(s.LastPlaybackCheckIn);
        if (!allowed.has(user) || !item || !Number.isFinite(check) || now - check > 60000 || check - now > 60000)
            continue;
        // Never add a synthetic play to the recorded counters, even on the first check-in.
        if (!rows.has(user)) rows.set(user, { user, name: allowed.get(user), count: 0, seconds: 0, active: [] });
        const r = rows.get(user);
        const key = s.Id + ':' + id(item.Id);
        r.active.push({
            key,
            technical: pipeline(s, facts.get(key)),
            paused: Boolean(s.PlayState?.IsPaused),
            title: titleFor(item),
            device: s.DeviceName || s.Client,
            client: s.Client,
            pos: secs(s.PlayState?.PositionTicks),
            length: secs(item.RunTimeTicks),
            check
        });
    }
    const cards = [...rows.values()];
    const latest = (v) => (v.active.length ? Math.max(...v.active.map((x) => x.check)) : v.stop || v.start);
    cards.sort((a, b) => Number(!!b.active.length) - Number(!!a.active.length) || latest(b) - latest(a));
    return { cards, now, missing: live && !sessions };
}
function userCard(row, now, live, expanded) {
    const initial = (row.name || '?').slice(0, 1).toUpperCase();
    const avatar = div('ar-avatar', initial);
    if (row.picture && /^[\da-f]{32}$/.test(row.user)) {
        const image = el('img', '');
        image.alt = '';
        image.width = image.height = 48;
        image.src = window.ApiClient.getUrl(`Users/${row.user}/Images/Primary`, { width: 96 });
        image.addEventListener('error', () => avatar.replaceChildren(initial));
        avatar.replaceChildren(image);
    }
    const info = div('ar-person', avatar, div('', el('strong', '', row.name)));
    const body = div('ar-info');
    if (row.active.length) {
        for (const stream of row.active) {
            const status = stream.paused ? 'Paused' : 'Playing';
            const badge = text('ar-badge ' + (stream.paused ? 'ar-paused' : 'ar-playing'), status);
            const time = position(stream.pos) + (stream.length ? ' / ' + position(stream.length) : '');
            const device = [...new Set([stream.device, stream.client].filter(Boolean))].join(' · ');
            body.append(
                div('ar-now', badge, text('ar-mini', time)),
                div('ar-title', stream.title),
                div('ar-dim', device)
            );
            if (stream.length) body.append(setProgress(div('ar-track'), stream.pos / stream.length));
            body.append(streamPanel(stream, expanded));
        }
    } else {
        const t = row.stop || row.start;
        const when = Number.isFinite(t)
            ? live && now - t < 86400000
                ? ago(t, now)
                : `${shortDay.format(t)}, ${shortTime.format(t)}`
            : 'Unavailable';
        const label = text('ar-ago', row.stop ? 'Stopped' : 'Started');
        const stamp = div('ar-now', label, el('strong', 'ar-ago-time', when));
        if (Number.isFinite(t)) stamp.title = `${shortDay.format(t)}, ${clock.format(t)}`;
        body.append(stamp, div('ar-title', row.title || 'Unknown item'), div('ar-dim', row.device || 'Unknown client'));
    }
    const totals = div('ar-stats', metric('Plays', nfmt(row.count)), metric('Watch time', duration(row.seconds)));
    const card = el('article', 'ar-user', info, body, totals);
    card.dataset.plays = String(row.count);
    card.dataset.seconds = String(row.seconds);
    return card;
}
function renderUsers({ cards, now, missing }, live, expanded) {
    const active = new Set(cards.flatMap((r) => r.active.map((v) => v.key)));
    for (const key of expanded) if (!active.has(key)) expanded.delete(key);
    const total = sum(cards.map((r) => r.count)),
        seconds = sum(cards.map((r) => r.seconds));
    const list = div('ar-list', ...cards.map((r) => userCard(r, now, live, expanded)));
    return div(
        'ar-report',
        summary(
            metric('Viewers', cards.length),
            metric('Total plays', nfmt(total)),
            metric('Watch time', duration(seconds))
        ),
        missing && div('ar-error', 'Live sessions unavailable. Showing recorded plays.'),
        cards.length ? list : empty()
    );
}

// Native, responsive graphics. Every chart has a text equivalent. A tap anywhere
// in a column selects it; the full-size picker and arrow keys reach narrow columns.
function series(heading, labels, stacks, format, state, name, after, defaultIndex) {
    const data = labels.map((_, i) => sum(stacks.map((s) => Number(s.values[i]) || 0)));
    const peak = scaleMax(data);
    if (!peak || !data.length) return panel(heading, empty());
    const row = div('ar-columns');
    const top = peak <= 3 ? peak : Math.ceil(peak / 2) * 2;
    const marks = div('ar-axis', text('', format(top)), text('', top % 2 ? '' : format(top / 2)), text('', format(0)));
    const scale = div('ar-x');
    const tickCount = Math.min(3, labels.length);
    for (let i = 0; i < tickCount; i++)
        scale.append(text('', labels[Math.round((i * (labels.length - 1)) / Math.max(tickCount - 1, 1))]));
    const field = div('ar-plot', marks, row, scale);
    field.setAttribute('aria-hidden', 'true');
    const picker = select(
        heading,
        labels.map((t, i) => [i, t]),
        0
    );
    const output = el('strong', 'ar-output');
    output.setAttribute('aria-live', 'polite');
    const detail = div('ar-legend');
    const cols = data.map((value, i) => {
        const box = div('ar-col');
        box.title = `${labels[i]}: ${format(value)}`;
        for (const s of stacks)
            if (s.values[i] > 0) {
                const seg = text('');
                seg.style.height = `${(100 * s.values[i]) / top}%`;
                seg.style.backgroundColor = s.color;
                box.append(seg);
            }
        row.append(box);
        return box;
    });
    const move = (n) => choose(Math.max(0, Math.min(data.length - 1, Number(picker.value) + n)));
    const prev = button('ar-step', '‹', () => move(-1), 'Previous interval');
    const next = button('ar-step', '›', () => move(1), 'Next interval');
    function choose(index) {
        const i = Math.max(0, Math.min(labels.length - 1, index));
        state[name] = labels[i];
        picker.value = String(i);
        prev.disabled = i === 0;
        next.disabled = i === data.length - 1;
        for (let j = 0; j < cols.length; j++) cols[j].classList.toggle('ar-selected', i === j);
        output.textContent = format(data[i]);
        detail.replaceChildren();
        if (after) after(detail, i);
    }
    picker.addEventListener('change', () => choose(Number(picker.value)));
    row.addEventListener('click', (event) => {
        const r = row.getBoundingClientRect();
        choose(Math.floor((labels.length * (event.clientX - r.left)) / r.width));
    });
    const index = labels.indexOf(state[name]);
    choose(index < 0 ? (defaultIndex ?? data.indexOf(peak)) : index);
    const card = panel(heading, field, div('ar-readout', prev, picker, next, output), after && detail);
    card.dataset.sum = String(sum(data));
    card.dataset.points = String(labels.length);
    return card;
}
function donut(heading, raw, prop, format) {
    const list = raw.filter((r) => r[prop] > 0).sort((a, b) => b[prop] - a[prop]);
    const total = sum(list.map((a) => a[prop]));
    if (!total) return panel(heading, empty());
    const items = list
        .slice(0, 10)
        .map((item, i) => ({ ...item, color: chartColor(raw.length <= 10 ? raw.indexOf(item) : i) }));
    if (list.length > 10) items.push({ label: 'Other', [prop]: sum(list.slice(10).map((a) => a[prop])) });
    const ring = div('ar-ring', div('ar-hole', el('strong', '', format(total)), text('ar-dim', 'Total')));
    const legend = div('ar-key');
    let at = 0;
    const stops = [];
    items.forEach((item) => {
        const end = at + (100 * item[prop]) / total,
            color = item.color || '#64748b';
        stops.push(`${color} ${at}% ${end}%`);
        at = end;
        legend.append(
            div('ar-line', dot(color), text('', item.label || 'Unknown'), el('strong', '', format(item[prop])))
        );
    });
    ring.style.backgroundImage = `conic-gradient(${stops.join(',')})`;
    const result = panel(heading, ring, legend);
    result.dataset.sum = String(total);
    return result;
}
function usage(matrix, state) {
    const buckets = Array(168).fill(0);
    for (const [key, value] of Object.entries(matrix)) {
        const [d, h] = key.split('-').map(Number);
        buckets[24 * d + h] += Number(value);
    }
    const hours = Array.from({ length: 24 }, (_, i) => i);
    const byDay = weekdays.map((_, d) => sum(buckets.slice(d * 24, (d + 1) * 24)));
    const byHour = hours.map((h) => sum(weekdays.map((_, d) => buckets[d * 24 + h])));
    if (!sum(byDay)) return empty();
    const graph = (name, labels, values, index) =>
        series(name, labels, [{ values, color: chartColor(index) }], duration, state, name);
    const heat = div('ar-heat');
    const head = div('ar-heat ar-heat-head', text('', ''), ...weekdays.map((day) => text('', day)));
    const readout = div('ar-heat-value');
    readout.setAttribute('aria-live', 'polite');
    const max = scaleMax(buckets);
    const chosen = state.hourOfWeek ?? buckets.indexOf(max);
    let last;
    hours.forEach((h) => {
        heat.append(text('', hr(h)));
        weekdays.forEach((day, d) => {
            const index = d * 24 + h,
                val = buckets[index],
                message = `${day}, ${hr(h)} · ${duration(val, true)}`;
            const show = () => {
                last?.classList.remove('ar-current');
                last = cell;
                cell.classList.add('ar-current');
                state.hourOfWeek = index;
                readout.textContent = message;
            };
            const cell = button('ar-bin', '', show, message);
            if (val) cell.style.backgroundColor = `rgba(41,182,220,${0.23 + 0.77 * Math.sqrt(val / max)})`;
            if (index === chosen) show();
            heat.append(cell);
        });
    });
    return div(
        'ar-columns2',
        div('ar-report', graph('By day of week', weekdays, byDay, 0), graph('By hour', hours.map(hr), byHour, 2)),
        panel('Weekly pattern', div('ar-heat-header', readout, head), heat)
    );
}
function histogram(bins, state) {
    const max = scaleMax(Object.keys(bins).map(Number));
    if (!Number.isSafeInteger(max) || max > 10000) return empty('Unexpected duration range.');
    const values = Array.from({ length: max + 1 }, (_, i) => Number(bins[i]) || 0);
    const labels = values.map((_, i) => `${5 * i}–${5 * i + 4}m`);
    return series('Plays per 5-minute interval', labels, [{ values, color: chartColor(1) }], nfmt, state, 'duration');
}
// Preserve the plugin's per-play removal control. Require an explicit action,
// confirm it, and restrict deletion to the selected record and user.
function removeButton(row, user, reload) {
    const rowId = String(row.RowId);
    if (!/^[1-9]\d*$/.test(rowId) || !/^[a-f0-9]{32}$/.test(user) || !/^[a-f0-9]{32}$/.test(id(row.Id))) return null;
    const remove = button('ar-remove', 'Remove', async () => {
        if (!window.confirm(`Remove this play of “${row.Name}” from Playback Reporting?`)) return;
        remove.disabled = true;
        try {
            const api = window.ApiClient;
            const sql = `DELETE FROM PlaybackActivity WHERE rowid = ${rowId} AND UserId = '${user}' AND ItemId = '${id(row.Id)}'`;
            const result = await api.ajax({
                type: 'POST',
                url: api.getUrl('user_usage_stats/submit_custom_query'),
                contentType: 'application/json',
                dataType: 'json',
                data: JSON.stringify({ CustomQueryString: sql, ReplaceUserId: false })
            });
            if (result.message?.startsWith('Error')) throw new Error();
            reload();
        } catch {
            remove.disabled = false;
            window.alert('Could not remove the play.');
        }
    });
    return remove;
}
async function playDetails(box, day, user, filter, stillActive, reload) {
    if (!/^[\da-f]{32}$/.test(id(user)) || !/^\d{4}-\d\d-\d\d$/.test(day)) return;
    box.replaceChildren(text('ar-dim', 'Loading plays…'));
    try {
        const items = await report(`${id(user)}/${day}/GetItems`, { filter, ...zoneParams(day) });
        if (!stillActive() || !box.isConnected || box.hidden) return;
        box.replaceChildren(
            ...items.map((r) =>
                div(
                    'ar-play',
                    div('ar-now', text('', r.Time), el('strong', '', duration(r.Duration, true))),
                    div('ar-title', r.Name),
                    div('ar-dim', [r.Type, r.Client, r.Device, r.Method].filter(Boolean).join(' · ')),
                    removeButton(r, id(user), reload)
                )
            )
        );
        if (!items.length) box.append(empty());
    } catch {
        if (box.isConnected) box.replaceChildren(empty('Could not load plays. Tap the user to retry.'));
    }
}
function playback(raw, isTime, state, filter, stillActive) {
    const people = raw.filter((u) => u.user_id !== 'labels_user');
    const dates = Object.keys(raw[0]?.user_usage || {}).sort();
    if (!people.length || !dates.length) return empty();
    const values = people.map((u, k) => ({
        name: u.user_name,
        user: u.user_id,
        color: chartColor(k),
        values: dates.map((d) => Number(u.user_usage[d]) || 0)
    }));
    const format = isTime ? duration : nfmt;
    const totalByDay = dates.map((_, j) => sum(values.map((v) => v.values[j])));
    let newest = dates.length - 1;
    while (newest > 0 && !totalByDay[newest]) newest--;
    function details(parent, index) {
        parent.append(text('ar-dim', `Select a user to see plays on ${dayName(dates[index])}.`));
        for (const person of values) {
            const count = person.values[index],
                box = div('ar-details'),
                key = person.user + dates[index];
            const show = (selected) => {
                toggle.setAttribute('aria-expanded', String(selected));
                arrow.textContent = selected ? '−' : '+';
                box.hidden = !selected;
                if (selected) playDetails(box, dates[index], person.user, filter, stillActive, state.reload);
                else box.replaceChildren();
            };
            const arrow = text('ar-sign', '+');
            const toggle = button('ar-person-line', dot(person.color), () => {
                const open = toggle.getAttribute('aria-expanded') !== 'true';
                if (open) state.open.add(key);
                else state.open.delete(key);
                show(open);
            });
            toggle.append(text('', person.name), el('strong', '', format(count)), arrow);
            toggle.disabled = !count;
            parent.append(toggle, box);
            show(count > 0 && state.open.has(key));
        }
    }
    return series(
        isTime ? 'Watch time by day' : 'Plays by day',
        dates.map(dayName),
        values,
        format,
        state,
        'day',
        details,
        newest
    );
}

function setup(root, index) {
    const date = el('input', '');
    date.type = 'date';
    date.value = localDate();
    date.setAttribute('aria-label', 'End date');
    const weekOptions = Array.from({ length: 12 }, (_, n) => [n + 1, n + 1]);
    // PlayActivity returns one point per calendar day. Keep the daily picker bounded.
    if (index !== 1) weekOptions.push([-1, 'All']);
    const weeks = select('Weeks', weekOptions, 4);
    const type = select(
        'Show',
        [
            ['count', 'Plays'],
            ['time', 'Watch time']
        ],
        'count'
    );
    const group = select(
        'Group by',
        groups.map((a, n) => [n, a[1]]),
        0
    );
    const filters = div('ar-controls', field('End date', date), field('Weeks', weeks));
    if (index === 1) filters.append(field('Show', type));
    if (index === 2) filters.append(field('Group by', group));
    const media = div('ar-types');
    media.setAttribute('role', 'group');
    media.setAttribute('aria-label', 'Media type');
    const today = button('ar-today', 'Today', () => {
        date.value = localDate();
        date.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const status = text('ar-status', 'Loading…');
    status.setAttribute('role', 'status');
    const refresh = button('ar-refresh', '↻', null, 'Refresh report');
    const body = div('ar-body');
    const notice = div('ar-error');
    notice.setAttribute('role', 'alert');
    const bar = div('ar-bar', el('h2', '', tabs[index][2]), div('ar-actions', today, refresh));
    const top = div('ar-top', bar, status, filters, media);
    root.replaceChildren(top, notice, body);
    return { date, weeks, type, group, media, today, status, refresh, body, notice, top };
}
export default function Reports(view, params) {
    const name = params.name;
    const index = tabs.slice(0, 5).findIndex((t) => t[0] === name);
    const root = view.querySelector('.content-primary');
    if (index < 0 || !root) return;
    const styles = el('link', '');
    styles.rel = 'stylesheet';
    styles.href = window.ApiClient.getUrl('web/ConfigurationPage', { name: 'playback_reporting.css' });
    view.prepend(styles);
    const nav = () => tabs.map(([key, title]) => ({ href: 'configurationpage?name=' + key, name: title }));
    root.classList.add('ar-reports');
    root.dataset.report = name;
    const ui = setup(root, index);
    const state = { open: new Set(), expanded: new Set(), reload: () => load(true) };
    let visible = false,
        timer,
        epoch = 0,
        following = true,
        busy = false,
        cached = '',
        fresh = '',
        lastTypes = '',
        typesAt = 0;
    const relevant = () => visible && view.isConnected && !document.hidden && !view.classList.contains('hide');
    const header = document.querySelector('.dashboard-appBar');
    const updateHeader = () => root.style.setProperty('--ar-top', `${header?.offsetHeight || 0}px`);
    const observer = header && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateHeader) : null;
    function updateTypes(types) {
        const sig = JSON.stringify(types);
        if (sig === lastTypes) return;
        const disabled = new Set([...ui.media.querySelectorAll('input:not(:checked)')].map((n) => n.value));
        lastTypes = sig;
        ui.media.replaceChildren(
            ...types.map((type) => {
                const item = el('input', '');
                item.type = 'checkbox';
                item.value = type;
                item.checked = !disabled.has(type);
                return el('label', '', item, text('', type));
            })
        );
    }
    async function load(force = false) {
        if (!view.isConnected || view.classList.contains('hide')) {
            hide();
            return;
        }
        if (!relevant() || (!force && (busy || !following))) return;
        // Ignore stale responses when the user changes filters or leaves the view.
        const run = ++epoch;
        const current = () => run === epoch && relevant();
        const today = localDate();
        if (following && ui.date.value !== today) {
            ui.date.value = today;
            delete state.day;
            state.open.clear();
        }
        const endDate = ui.date.value;
        ui.today.hidden = following;
        if (!endDate || !ui.date.validity.valid) {
            ui.notice.textContent = 'Select a valid end date.';
            ui.status.textContent = '';
            ui.refresh.removeAttribute('aria-busy');
            busy = false;
            return;
        }
        const days = Number(ui.weeks.value) === -1 ? 18250 : Number(ui.weeks.value) * 7;

        const q = { endDate, ...zoneParams(endDate), days };
        busy = true;
        ui.refresh.setAttribute('aria-busy', 'true');
        try {
            const filtered = index === 1 || index === 3 || index === 4;
            if (filtered && Date.now() - typesAt >= 25000) {
                const types = await report('type_filter_list');
                if (!current()) return;
                updateTypes(types);
                typesAt = Date.now();
            }
            const filter = [...ui.media.querySelectorAll('input:checked')].map((n) => n.value).join(',');
            if (filtered) q.filter = filter;
            const group = Number(ui.group.value),
                dataType = ui.type.value;
            let raw;
            if (filtered && !filter) raw = null;
            else if (index === 0) raw = await users(q, following);
            else if (index === 1) raw = await report('PlayActivity', { ...q, dataType });
            else if (index === 2) raw = await report(groups[group][0], q);
            else if (index === 3) raw = await report('HourlyReport', q);
            else raw = await report('DurationHistogramReport', q);
            if (!current()) return;
            const sig = index === 0 ? null : JSON.stringify([q, group, dataType, raw]);
            if (index === 0 || sig !== cached || force || (index === 1 && state.open.size)) {
                let content;
                if (!raw) content = empty(lastTypes === '[]' ? 'No recorded media types.' : 'Select a media type.');
                else if (index === 0) content = renderUsers(raw, following, state.expanded);
                else if (index === 1) content = playback(raw, dataType === 'time', state, filter, relevant);
                else if (index === 2)
                    content = div(
                        'ar-columns2',
                        donut('Plays', raw, 'count', nfmt),
                        donut('Watch time', raw, 'time', duration)
                    );
                else if (index === 3) content = usage(raw, state);
                else content = histogram(raw, state);
                // Keep keyboard focus on the same chart control across refreshes.
                const selector = 'button, select, summary';
                const focused = ui.body.contains(document.activeElement)
                    ? [...ui.body.querySelectorAll(selector)].indexOf(document.activeElement)
                    : -1;
                ui.body.replaceChildren(content);
                cached = sig;
                if (focused >= 0) ui.body.querySelectorAll(selector)[focused]?.focus({ preventScroll: true });
            }
            fresh = clock.format(new Date());
            ui.status.textContent = `Updated ${fresh}` + (following ? ' · every 30s' : '');
            ui.status.classList.toggle('ar-live', following);
            ui.notice.textContent = '';
            root.dataset.updated = String(Date.now());
        } catch {
            if (!current()) return;
            ui.status.classList.remove('ar-live');
            ui.status.textContent = fresh ? 'Last updated ' + fresh : 'Not updated';
            ui.notice.textContent = 'Could not refresh the report. Check your connection and tap refresh.';
        } finally {
            if (run === epoch) {
                busy = false;
                ui.refresh.removeAttribute('aria-busy');
            }
        }
    }
    function cancel() {
        epoch++;
        busy = false;
        clearInterval(timer);
        ui.refresh.removeAttribute('aria-busy');
    }
    function resume() {
        cancel();
        if (!visible || document.hidden) return;
        // Jellyfin may be restoring a previously hidden view on this frame.
        const generation = epoch;
        queueMicrotask(() => {
            if (generation !== epoch || !relevant()) return;
            load(true);
            timer = setInterval(() => load(), 30000);
        });
    }
    ui.top.addEventListener('change', (e) => {
        if (e.target === ui.date) following = ui.date.value === localDate();
        state.open.clear();
        delete state.day;
        cached = '';
        fresh = '';
        delete root.dataset.updated;
        ui.body.replaceChildren();
        ui.status.textContent = 'Loading…';
        ui.status.classList.remove('ar-live');
        ui.notice.textContent = '';
        load(true);
    });
    ui.refresh.addEventListener('click', () => {
        if (!busy) {
            typesAt = 0;
            load(true);
        }
    });
    view.addEventListener('viewshow', () => {
        window.LibraryMenu.setTabs(index === 0 ? 'user_report' : 'playback_reporting', index, nav);
        visible = true;
        updateHeader();
        if (header) observer?.observe(header);
        document.addEventListener('visibilitychange', resume);
        window.addEventListener('pageshow', resume);
        window.addEventListener('pagehide', cancel);
        resume();
    });
    function hide() {
        visible = false;
        cancel();
        observer?.disconnect();
        document.removeEventListener('visibilitychange', resume);
        window.removeEventListener('pageshow', resume);
        window.removeEventListener('pagehide', cancel);
    }
    view.addEventListener('viewbeforehide', hide);
    view.addEventListener('viewhide', hide);
    view.addEventListener('viewdestroy', hide);
}
