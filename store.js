// Onde ficam os dados. No Claude, na base de dados privada de quem abre a página;
// no site, na conta Google de quem entrar (cloud.js), ou então no próprio navegador. Quem usa isto só vê { write } e recebe os registos em onData(registos, certos).
// 'certos' é falso enquanto só há uma cópia antiga, ainda não confirmada.
(function () {
  const KEY = 'gestor.v1';

  function local(onData, onStatus, label) {
    const read = () => {
      try { return new Map(Object.entries(JSON.parse(localStorage.getItem(KEY) || '{}'))); }
      catch { return new Map(); }
    };
    addEventListener('storage', e => { if (e.key === KEY) onData(read(), true); });
    onData(read(), true);
    onStatus('ok', label);
    return {
      write(ops) {
        const docs = read();
        for (const { id, doc } of ops) doc ? docs.set(id, doc) : docs.delete(id);
        try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(docs))); onStatus('ok', label); }
        catch { onStatus('bad', 'Este navegador não deixa guardar'); }
      },
      retry() {},
    };
  }

  function remote(list, onData, onStatus) {
    let server = new Map(), busy = false, sure = false;
    const pending = new Map(); // o que ainda não chegou à base de dados
    const show = () => {
      const docs = new Map(server);
      for (const [id, doc] of pending) doc ? docs.set(id, doc) : docs.delete(id);
      onData(docs, sure);
    };
    const slow = setTimeout(() => onStatus('bad', 'Sem ligação aos teus dados'), 10000);
    list.onSnapshot(snap => {
      server = new Map(snap.docs.map(d => [d.id, d.data()]));
      if (snap.metadata.fromCache && !server.size) return; // ainda não é resposta
      sure = !snap.metadata.fromCache;
      if (sure) { clearTimeout(slow); if (!pending.size) onStatus('ok', 'Guardado na tua conta'); }
      show();
    }, () => { clearTimeout(slow); onStatus('bad', 'Sem ligação. Recarrega a página'); });

    async function flush() {
      if (busy) return;
      busy = true;
      onStatus('busy', 'A guardar');
      let tries = 0;
      while (pending.size) {
        const [id, doc] = pending.entries().next().value;
        try {
          await (doc ? list.doc(id).set(doc) : list.doc(id).delete());
          if (doc) server.set(id, doc); else server.delete(id);
          if (pending.get(id) === doc) pending.delete(id);
          tries = 0;
        } catch (e) {
          if (++tries < 3 && e?.code !== 'quota_exceeded') { await new Promise(r => setTimeout(r, 600 * tries + Math.random() * 400)); continue; }
          busy = false;
          return onStatus('retry', 'Não ficou guardado');
        }
      }
      busy = false;
      onStatus('ok', 'Guardado na tua conta');
    }
    addEventListener('beforeunload', e => { if (pending.size) e.preventDefault(); });
    return {
      write(ops) { for (const { id, doc } of ops) { pending.delete(id); pending.set(id, doc); } flush(); },
      retry: flush,
    };
  }

  self.openStore = async function (onData, onStatus, account) {
    if (self.Cloud?.on && Cloud.wasIn) {
      onStatus('busy', 'A abrir a tua conta');
      try { const s = await Cloud.open(onData, onStatus, account); if (s) return s; }
      catch { onStatus('bad', 'Sem ligação à tua conta. Recarrega a página'); return null; }
    }
    if (!self.claude?.use) return local(onData, onStatus, 'Guardado neste navegador');
    onStatus('busy', 'A abrir');
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]).catch(() => []);
    const id = db && user && await user.id();
    if (!id) return local(onData, onStatus, 'Guardado só neste navegador');
    return remote(db.collection('data/users/' + id), onData, onStatus);
  };
})();
