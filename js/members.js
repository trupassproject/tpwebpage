(() => {
  // Publishable key: made to be public. Access is decided by the database's own rules, not by this key.
  const API = "https://uemspezaqxmkhenimwuf.supabase.co";
  const KEY = "sb_publishable_tQ4U4eXrA7xoELjYrZ3OAg_EN5M6pfP";
  const $ = (id) => document.getElementById(id);
  let session = null;

  // Kept in this browser until "Log out" or until the login ends, so a login from the morning still works later in the day.
  const store = {
    get() { try { return JSON.parse(localStorage.getItem("trupass-members") || "null"); } catch { return null; } },
    set(v) { try { v ? localStorage.setItem("trupass-members", JSON.stringify(v)) : localStorage.removeItem("trupass-members"); } catch {} }
  };

  // Each login token lasts eight hours; the stored refresh token renews it, so a member stays logged in on this browser until "Log out".
  // Returns false when there is no usable login. Only a refusal by the server ends the stored login, not a network fault.
  async function renew() {
    // Another tab may have renewed or logged out already: a refresh token can be used once.
    const stored = store.get();
    if (!stored || !stored.refresh) return false;
    session = stored;
    if (session.expires > Date.now() + 60000) return true;
    try {
      const res = await fetch(API + "/auth/v1/token?grant_type=refresh_token", {
        method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: session.refresh })
      });
      if (res.status === 400 || res.status === 401) store.set(null);
      if (!res.ok) return false;
      const { access_token, refresh_token, expires_in } = await res.json();
      session = { token: access_token, refresh: refresh_token, email: session.email, expires: Date.now() + expires_in * 1000 };
      store.set(session);
      return true;
    } catch { return false; }
  }

  async function call(path, opts = {}) {
    if (session && session.expires < Date.now() + 60000 && !(await renew())) {
      if (!store.get()) { signOut(true); throw new Error("expired"); }
    }
    if (!session) { signOut(true); throw new Error("expired"); }
    const headers = { apikey: KEY, ...(opts.headers || {}) };
    if (session) headers.Authorization = "Bearer " + session.token;
    const res = await fetch(API + path, { ...opts, headers });
    if (res.status === 401 || res.status === 403) { signOut(true); throw new Error("expired"); }
    return res;
  }

  function show(loggedIn) {
    $("login").hidden = loggedIn;
    $("area").hidden = !loggedIn;
    if (loggedIn) $("who").textContent = session.email;
  }

  async function loadDocs() {
    const list = $("docs");
    list.replaceChildren();
    $("area-msg").textContent = "";
    try {
      const res = await call("/rest/v1/rpc/trupass_documents", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (!res.ok) throw new Error("list");
      const rows = await res.json();
      if (!rows.length) { $("area-msg").textContent = "No documents yet."; return; }
      for (const d of rows) {
        const li = document.createElement("li");
        const h = document.createElement("h2"); h.textContent = d.title;
        const meta = document.createElement("div"); meta.className = "meta";
        const t = document.createElement("time"); t.dateTime = d.doc_date;
        t.textContent = new Date(d.doc_date + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
        const tag = document.createElement("span"); tag.className = "tag publication"; tag.textContent = d.category;
        meta.append(t, tag);
        const p = document.createElement("p"); p.textContent = d.summary || "";
        const b = document.createElement("button"); b.className = "btn"; b.type = "button"; b.textContent = "Open";
        b.addEventListener("click", () => openDoc(d.file_path));
        li.append(h, meta, p, b);
        list.append(li);
      }
    } catch (e) {
      if (e.message !== "expired") $("area-msg").textContent = "The documents could not be loaded. Please try again.";
    }
  }

  async function openDoc(path) {
    const win = window.open("", "_blank");
    try {
      const res = await call("/storage/v1/object/sign/trupass-members/" + path.split("/").map(encodeURIComponent).join("/"), {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 300 })
      });
      if (!res.ok) throw new Error("sign");
      const { signedURL } = await res.json();
      const url = API + "/storage/v1" + signedURL;
      if (win) { win.opener = null; win.location = url; } else { location.href = url; }
    } catch (e) {
      if (win) win.close();
      if (e.message !== "expired") $("area-msg").textContent = "This document could not be opened. Please try again.";
    }
  }

  async function signOut(expired) {
    if (!expired && session && session.expires < Date.now() + 60000) await renew();
    const token = session && session.token;
    session = null; store.set(null);
    // scope=local: end this login only, not the same person's logins elsewhere in the shared database.
    if (token && !expired) fetch(API + "/auth/v1/logout?scope=local", { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + token } }).catch(() => {});
    show(false);
    say(expired ? "Your login has ended. Ask for a new login link." : "");
  }

  function say(text, ok) {
    const m = $("login-msg");
    m.className = ok ? "msg ok" : "msg";
    m.textContent = text;
  }

  // Same answer whether or not the address is on the members list, so the page does not reveal who is a member.
  function sent(email) {
    const m = $("login-msg");
    m.className = "msg ok";
    const a = document.createElement("a");
    a.href = "mailto:b.ozkan@tue.nl"; a.textContent = "b.ozkan@tue.nl";
    m.replaceChildren("If " + email + " is on the TruPASS members list, a login link is on its way. Open it on this device; it works once. No mail within a few minutes? Then your address is probably not on the list (or you asked several times: wait an hour): please contact the project leader, Baris Ozkan (", a, "), to be added.");
  }

  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  $("login").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const email = $("email").value.trim().toLowerCase();
    say("");
    if (!EMAIL.test(email)) { say("Enter a complete e-mail address."); return; }
    $("send").disabled = true;
    try {
      // The server checks the members list and mails the link; it answers every address the same way.
      const res = await fetch(API + "/functions/v1/trupass-login", {
        method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email })
      });
      if (res.ok) { sent(email); return; }
      say("The login link could not be sent. Please try again.");
    } catch {
      say("The members area cannot be reached right now. Please try again.");
    } finally {
      $("send").disabled = false;
    }
  });

  // Coming back from the e-mailed link: the one-time code arrives after "#". Read it, remove it from the address bar,
  // and use it only when the member clicks, so a mail scanner that opens the link does not use it up.
  function fromLink() {
    const hash = new URLSearchParams(location.hash.slice(1)).get("th");
    if (!hash) return false;
    history.replaceState(null, "", location.pathname + location.search);
    $("login").hidden = true;
    $("confirm").hidden = false;
    $("enter").addEventListener("click", async () => {
      $("enter").disabled = true;
      try {
        const res = await fetch(API + "/auth/v1/verify", {
          method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ type: "email", token_hash: hash })
        });
        if (!res.ok) throw new Error("verify");
        const data = await res.json();
        session = { token: data.access_token, refresh: data.refresh_token, email: data.user.email, expires: Date.now() + data.expires_in * 1000 };
        store.set(session);
        $("confirm").hidden = true;
        show(true);
        loadDocs();
      } catch {
        $("confirm").hidden = true;
        show(false);
        say("This login link has expired or was already used. Ask for a new one.");
      }
    });
    return true;
  }

  $("logout").addEventListener("click", () => signOut(false));

  (async () => {
    addEventListener("hashchange", () => { if (location.hash.startsWith("#th=")) location.reload(); });
    if (fromLink()) return;
    const saved = store.get();
    if (!saved) return;
    session = saved;
    if (saved.expires > Date.now() + 60000 || await renew()) { show(true); loadDocs(); } else { session = null; if (store.get()) say("The members area cannot be reached right now. Reload to try again."); }
  })();
})();
