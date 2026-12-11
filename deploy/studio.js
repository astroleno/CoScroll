const el = (id) => document.getElementById(id);
let online = false,
  directUpload = false;
const fields = ['id', 'title', 'artist', 'recording', 'description'];
let draft = {},
  models = [],
  anchors = {},
  lines = [],
  upload,
  objectUrl,
  dirty = false,
  pending = false;
let active = -1,
  version = 0;
const option = (label, value) => new Option(label, value);
function status(message, error = false) {
  el('status').textContent = message;
  el('status').classList.toggle('error', error);
}
async function api(path, form) {
  const response = await fetch('.' + path, form ? { method: 'POST', body: form } : {});
  if (response.status === 401 && online) {
    throw new Error('登录已过期，请重新登录后再保存');
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || '请求失败');
  return result;
}
async function list(id) {
  const data = await api('/list');
  models = data.models;
  online = !!data.online;
  directUpload = !!data.directUpload;
  el('logout').hidden = !online;
  el('tracks').replaceChildren(...data.items.map((i) => option(i.title + (i.draft ? ' · 草稿' : ''), i.id)));
  if (id) el('tracks').value = id;
}
function title() {
  el('heading').textContent = el('title').value || '新增曲目';
  el('byline').textContent = [el('artist').value, el('recording').value].filter(Boolean).join(' · ');
}
function changed(invalidate = true) {
  dirty = true;
  status('有未保存的修改');
  el('accept').hidden = true;
  if (invalidate) {
    el('openingStatus').hidden = false;
    el('opening').hidden = true;
    el('openingStatus').textContent = '保存后可制作本版手迹。';
  }
  title();
}
function show(d) {
  version++;
  draft = d;
  dirty = false;
  upload = null;
  anchors = { ...d.anchors };
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
  for (const key of fields) el(key).value = d[key] || '';
  el('id').readOnly = !!d.id;
  el('audio').pause();
  if (d.audio) el('audio').src = './audio/' + d.id + '?v=' + d.revision;
  else el('audio').removeAttribute('src');
  el('audio').load();
  el('audioLabel').textContent = d.audio ? '更换 MP3' : '选择 MP3';
  el('mp3').value = el('lrc').value = '';
  el('source').value = d.lyrics || '';
  el('source').hidden = true;
  el('table').hidden = false;
  el('edit').textContent = '编辑 LRC';
  el('opening').hidden = !d.opening;
  if (d.opening) {
    el('opening').src = './opening/' + d.id + '?v=' + d.opening.revision;
    el('opening').alt = d.opening.text;
  }
  el('openingStatus').textContent = d.opening ? '' : '待制作专属短序和手迹';
  el('openingStatus').hidden = !!d.opening;
  el('accept').hidden = !d.previewed;
  title();
  render();
  status(d.revision ? '已保存草稿' : '');
  if (online && d.revision)
    followJob(d.id, d.revision).catch((e) => {
      if (draft.id === d.id) status(e.message, true);
    });
}
function render() {
  active = -1;
  lines = el('source')
    .value.split(/\r?\n/)
    .map((row) => row.trim().match(/^\[(\d{2,}):(\d{2})(?:\.(\d{1,3}))?\](.*)$/))
    .filter(Boolean)
    .map((m) => ({
      label: m[0].slice(1, m[0].indexOf(']')),
      time: Number(m[1]) * 60 + Number(m[2]) + Number((m[3] || '').padEnd(3, '0')) / 1000,
      text: m[4].trim(),
    }))
    .sort((a, b) => a.time - b.time);
  const rows = el('rows');
  rows.replaceChildren();
  for (const line of lines) {
    const row = document.createElement('div');
    row.className = 'row';
    for (const [cls, value] of [
      ['time', line.label],
      ['verse', line.text || '间奏'],
    ]) {
      const btn = document.createElement('button');
      btn.className = cls;
      btn.textContent = value;
      btn.onclick = () => {
        if (el('audio').readyState) el('audio').currentTime = line.time;
      };
      row.append(btn);
    }
    const sel = document.createElement('select');
    sel.setAttribute('aria-label', line.label + ' 锚字');
    sel.append(option('—', ''));
    const matches = [...new Set([...line.text].filter((c) => models.includes(c)))];
    const rest = models.filter((c) => !matches.includes(c));
    if (matches.length) {
      const g = document.createElement('optgroup');
      g.label = '本句';
      g.append(...matches.map((c) => option(c, c)));
      sel.append(g);
    }
    const group = document.createElement('optgroup');
    group.label = '全部玉字';
    group.append(...rest.map((c) => option(c, c)));
    sel.append(group);
    sel.value = anchors[line.time] || '';
    sel.onchange = () => {
      if (sel.value) anchors[line.time] = sel.value;
      else delete anchors[line.time];
      changed(false);
    };
    row.append(sel);
    rows.append(row);
  }
  if (!lines.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = '导入 LRC 后，在这里逐句试听。';
    rows.append(empty);
  }
  highlight();
}
function highlight() {
  const time = el('audio').currentTime;
  const index = lines.findLastIndex((line) => line.time <= time);
  if (active === index) return;
  const rows = el('rows');
  rows.children[active]?.classList.remove('active');
  active = index;
  rows.children[index]?.classList.add('active');
  if (!el('audio').paused && index >= 0) {
    const row = rows.children[index];
    if (
      row.offsetTop > rows.offsetTop + rows.scrollTop + rows.clientHeight - row.offsetHeight ||
      row.offsetTop < rows.offsetTop + rows.scrollTop
    )
      rows.scrollTop = row.offsetTop - rows.offsetTop;
  }
}
el('audio').ontimeupdate = highlight;
fields.forEach((key) => (el(key).oninput = () => changed()));
el('source').oninput = () => changed();
el('edit').onclick = () => {
  const edit = el('source').hidden;
  el('source').hidden = !edit;
  el('table').hidden = edit;
  el('edit').textContent = edit ? '返回校对' : '编辑 LRC';
  if (!edit) {
    render();
    prune();
  } else el('source').focus();
};
function prune() {
  for (const t of Object.keys(anchors))
    if (
      !lines.some((l) => l.time === Number(t)) &&
      draft.lyrics?.replace(/\r\n/g, '\n') !== el('source').value
    )
      delete anchors[t];
}
async function importFiles(files) {
  const start = version;
  for (const file of files) {
    if (/\.mp3$/i.test(file.name)) {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      upload = file;
      objectUrl = URL.createObjectURL(file);
      el('audio').src = objectUrl;
      el('audioLabel').textContent = file.name;
      changed();
    } else if (/\.lrc$/i.test(file.name)) {
      const lyrics = await file.text();
      if (version !== start) return;
      el('source').value = lyrics;
      render();
      prune();
      changed();
    } else status('请选择 MP3 或 LRC 文件', true);
  }
}
for (const id of ['mp3', 'lrc'])
  el(id).onchange = (e) => importFiles(e.target.files).catch((e) => status(e.message, true));
el('drop').ondragover = (e) => {
  e.preventDefault();
  el('drop').classList.add('drag');
};
el('drop').ondragleave = () => el('drop').classList.remove('drag');
el('drop').ondrop = (e) => {
  e.preventDefault();
  el('drop').classList.remove('drag');
  if (!pending) importFiles(e.dataTransfer.files).catch((e) => status(e.message, true));
};
function discard() {
  return !dirty || confirm('离开这首曲目并放弃未保存的修改？');
}
async function task(fn) {
  if (pending) return;
  pending = true;
  document.querySelector('main').inert = true;
  try {
    await fn();
  } catch (e) {
    status(e.message, true);
  } finally {
    pending = false;
    document.querySelector('main').inert = false;
  }
}
el('tracks').onchange = () =>
  task(async () => {
    if (discard()) show(await api('/track/' + el('tracks').value));
    else el('tracks').value = draft.id || '';
  });
el('add').onclick = () => {
  if (discard()) {
    el('tracks').selectedIndex = -1;
    show({});
    el('title').focus();
  }
};
window.onbeforeunload = (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = '';
  }
};
async function save() {
  if (!dirty && draft.revision) return;
  const id = el('id').value.trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error('曲目标识请使用小写字母、数字和连字符');
  render();
  prune();
  const form = new FormData();
  for (const key of fields) form.set(key, el(key).value);
  form.set('base', draft.base || '');
  form.set('revision', draft.revision || '');
  form.set('anchors', JSON.stringify(anchors));
  form.set('lyrics', el('source').value);
  if (upload && directUpload) {
    const metadata = new FormData();
    metadata.set('bytes', upload.size);
    const ticket = await api('/upload/' + id, metadata);
    const payload = new FormData();
    for (const [key, value] of Object.entries(ticket.fields)) payload.set(key, value);
    payload.set('file', upload);
    status('正在上传录音…');
    const result = await fetch(ticket.url, { method: 'POST', body: payload, credentials: 'omit' });
    if (!result.ok) throw new Error('录音上传失败，请重试');
    form.set('upload', ticket.id);
  } else if (upload) form.set('mp3', upload);
  show(await api('/save/' + id, form));
  await list(id);
}
el('save').onclick = () => task(save);
for (const action of ['preview', 'prepare', 'accept'])
  el(action).onclick = () =>
    task(async () => {
      if (action === 'accept' && !confirm('确认已试播当前草稿，并将它写入待发布曲库？')) return;
      const tab = action === 'preview' ? window.open('about:blank', '_blank') : null;
      if (tab) tab.opener = null;
      try {
        await save();
        status(
          { preview: '正在准备草稿播放器…', prepare: '正在准备专属手迹…', accept: '正在检查曲库…' }[action],
        );
        const form = new FormData();
        form.set('revision', draft.revision);
        const result = await api('/' + action + '/' + draft.id, form);
        if (action === 'preview') {
          show(result.draft);
          if (tab) tab.location = result.url;
          else location.assign(result.url);
          status('已打开草稿播放器');
        } else if (result.job) {
          await followJob(draft.id, result.job);
        } else {
          show(result);
          await list(draft.id);
          status(action === 'prepare' ? '手迹已就绪' : '已入库，待发布');
        }
      } catch (e) {
        tab?.close();
        throw e;
      }
    });
async function followJob(id, revision) {
  const current = version;
  while (version === current) {
    const j = await api('/job/' + id + '?revision=' + encodeURIComponent(revision));
    if (version !== current) return;
    if (j.status === 'done') {
      const latest = await api('/track/' + id);
      if (latest.revision !== draft.revision && !dirty) show(latest);
      status('手迹已就绪');
      return;
    }
    if (j.status === 'failed') throw new Error(j.message);
    if (!['running', 'queued'].includes(j.status)) return;
    status('正在制作手迹，可以关闭后再回来。');
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
}
await task(async () => {
  await list();
  show(await api('/track/' + el('tracks').value));
});
