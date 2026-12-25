// Conta com e-mail e palavra-passe e dados online (Firebase). Só é usado se config.js o ligar.
// Cada pessoa tem os seus registos em users/<id>/items, e as regras não deixam mais ninguém lá chegar.
(function () {
  const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
  const HERE = 'gestor.v1', MOVED = 'gestor.v1.moved', FLAG = 'gestor.account', KEEP = 'gestor.keep';
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const put = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* sem armazenamento, segue */ } };

  let loading;
  function load() {
    return loading ||= (async () => {
      const [app, auth, fire] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(SDK + n + '.js')));
      const a = app.initializeApp(self.GESTOR_FIREBASE), who = auth.getAuth(a);
      who.useDeviceLanguage();
      await who.authStateReady();
      return { auth, fire, app: a, who };
    })().catch(e => { loading = null; throw e; });
  }

  // Devolve o que correu mal, ou nada se entrou (e a página recarrega já com a conta).
  const WHY = {
    'auth/invalid-credential': 'O e-mail ou a palavra-passe não estão certos.',
    'auth/wrong-password': 'O e-mail ou a palavra-passe não estão certos.',
    'auth/user-not-found': 'O e-mail ou a palavra-passe não estão certos.',
    'auth/email-already-in-use': 'Já há uma conta com esse e-mail. Escolhe Entrar.',
    'auth/weak-password': 'Essa palavra-passe é fácil de adivinhar. Escolhe outra mais longa.',
    'auth/password-does-not-meet-requirements': 'Essa palavra-passe é fácil de adivinhar. Escolhe outra mais longa.',
    'auth/invalid-email': 'Esse e-mail não parece certo.',
    'auth/user-disabled': 'Esta conta foi desativada.',
    'auth/too-many-requests': 'Foram muitas tentativas. Espera uns minutos e tenta de novo.',
  };
  const why = e => WHY[e?.code] || 'Não deu. Vê se tens internet e tenta de novo.';
  async function signIn(email, password, create) {
    try {
      const { auth, who } = await load();
      await (create ? auth.createUserWithEmailAndPassword : auth.signInWithEmailAndPassword)(who, email, password);
    } catch (e) { return why(e); }
    put(FLAG, '1');
    location.reload();
  }
  async function forgot(email) {
    try { const { auth, who } = await load(); await auth.sendPasswordResetEmail(who, email); }
    catch (e) { if (e?.code !== 'auth/user-not-found') return why(e); } // não revela quem tem conta
  }

  // O que está guardado neste navegador e ainda não está na conta.
  function local() {
    try { return Object.entries(JSON.parse(get(HERE) || '{}')).map(([id, d]) => [id, Core.clean(d)]).filter(e => e[1]); }
    catch { return []; }
  }

  // askJoin(n) pergunta se é para juntar n registos deste navegador aos que já há na conta.
  async function open(onData, onStatus, { askJoin, onMoved }) {
    const { auth, fire, app, who } = await load();
    const user = who.currentUser;
    if (!user) { put(FLAG, null); return null; }

    const db = fire.initializeFirestore(app, { localCache: fire.persistentLocalCache({ tabManager: fire.persistentMultipleTabManager() }) });
    const items = fire.collection(db, 'users', user.uid, 'items');
    let busy = 0, sure = false, joined = false, last = null, timer;
    const SAVED = 'Guardado na tua conta';
    const calm = () => { if (!busy && sure) onStatus('ok', SAVED); };
    const offline = () => onStatus('ok', 'Sem internet. Segue para a conta quando voltar');

    // Cada mudança vai inteira ou não vai: um cofre nunca fica eliminado sem o dinheiro ter voltado.
    async function write(ops) {
      busy++;
      onStatus('busy', 'A guardar');
      clearTimeout(timer);
      timer = setTimeout(() => busy && offline(), 6000);
      try {
        for (let i = 0; i < ops.length; i += 400) {
          const batch = fire.writeBatch(db);
          for (const { id, doc } of ops.slice(i, i + 400)) doc ? batch.set(fire.doc(items, id), doc) : batch.delete(fire.doc(items, id));
          await batch.commit();
        }
        busy--;
        calm();
        return true;
      } catch (e) {
        busy--;
        onStatus('bad', e?.code === 'resource-exhausted' ? 'Limite de hoje atingido. A última mudança não ficou' : 'A última mudança não ficou guardada');
        return false;
      }
    }

    // Passa para a conta o que já havia neste navegador. Só sai daqui depois de estar lá.
    async function join(there) {
      const mine = local(), missing = mine.filter(([id]) => !there.has(id));
      if (!mine.length || get(KEEP) === user.uid) return;
      if (missing.length) {
        const known = new Set(mine.map(e => e[0]));
        const fresh = [...there.keys()].every(id => known.has(id)); // conta vazia, ou passagem que ficou a meio
        if (!fresh && !await askJoin(missing.length)) { put(KEEP, user.uid); return; }
        if (!await write(missing.map(([id, doc]) => ({ id, doc })))) return;
      }
      put(MOVED, get(HERE));
      put(HERE, null);
      if (missing.length) onMoved(missing.length);
    }

    const slow = setTimeout(() => { if (!sure) onStatus('bad', 'Sem ligação à tua conta'); }, 10000);
    fire.onSnapshot(items, { includeMetadataChanges: true }, async snap => {
      last = new Map(snap.docs.map(d => [d.id, d.data()]));
      if (snap.metadata.fromCache) { if (last.size) onData(last, sure && joined); return; }
      sure = true;
      clearTimeout(slow);
      calm();
      if (joined) return onData(last, true);
      if (joined === null) return onData(last, false);
      joined = null; // a tratar do que havia neste navegador
      onData(last, false);
      await join(last);
      joined = true;
      onData(last, true);
    }, e => {
      clearTimeout(slow);
      onStatus('bad', e?.code === 'permission-denied' ? 'A conta não deixou abrir os dados' : 'Sem ligação. Recarrega a página');
    });

    return {
      write, retry() {}, email: user.email,
      // Limpa também a cópia que fica neste aparelho, para quem o usar a seguir não a ver.
      async signOut(force) {
        const sent = await Promise.race([fire.waitForPendingWrites(db).then(() => true), new Promise(r => setTimeout(r, 4000, false))]);
        if (!sent && !force) return false;
        put(FLAG, null);
        put(MOVED, null);
        await auth.signOut(who);
        await fire.terminate(db);
        await fire.clearIndexedDbPersistence(db).catch(() => {});
        location.reload();
        return true;
      },
    };
  }

  self.Cloud = { get on() { return !!self.GESTOR_FIREBASE && !self.claude?.use; }, get wasIn() { return get(FLAG) === '1'; }, load, signIn, forgot, open };
})();
