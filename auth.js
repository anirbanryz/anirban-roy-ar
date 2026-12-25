const $ = s => document.querySelector(s);
const MOBILE = /^[6-9]\d{9}$/;
const ERR = {
  "auth/email-already-in-use":"This email already has an account. Log in instead.",
  "auth/invalid-credential":"Wrong email or password.", "auth/wrong-password":"Current password is wrong.",
  "auth/too-many-requests":"Too many attempts. Wait a while, then try again.",
  "auth/network-request-failed":"No connection. Check your internet." };
const say = (form, text) => form.querySelector("output").textContent = text;

export function initAuth(app, au, fs){
  const auth = app && au.getAuth(app), db = app && fs.getFirestore(app);
  let busy = false;
  const show = mode => { for(const f of ["login","register"]) $("#"+f).hidden = f!==mode; };
  document.querySelectorAll("[data-show]").forEach(b=>b.onclick=()=>show(b.dataset.show));
  document.querySelectorAll(".eye").forEach(c=>c.onchange=()=>
    c.closest("form").querySelectorAll("[data-pw]").forEach(i=>i.type=c.checked?"text":"password"));
  const paint = name => { const n=name||"Student"; $("#name").textContent=n; $("#me").textContent=n[0].toUpperCase(); };

  const handle = (id, fn) => $("#"+id).onsubmit = async e => {
    e.preventDefault(); const f=e.target, btn=f.querySelector("button[type=submit]");
    if(!auth) return say(f,"Setup needed: add your Firebase settings in firebase-config.js.");
    btn.disabled=true; busy=true; say(f,"Please wait…");
    try { say(f, await fn(Object.fromEntries(new FormData(f)), f) || ""); }
    catch(x){ console.error(x); say(f, ERR[x.code] || x.message); }
    btn.disabled=false; busy=false;
  };
  const check = d => {
    if(d.name.trim().length<2 || d.name.trim().length>60) throw Error("Enter your full name (2 to 60 letters).");
    if(!MOBILE.test(d.mobile)) throw Error("Enter a 10-digit Indian mobile number.");
  };
  const save = (d, extra={}) => fs.setDoc(fs.doc(db,"users",auth.currentUser.uid),
    { name:d.name.trim(), mobile:d.mobile, email:auth.currentUser.email, updatedAt:fs.serverTimestamp(), ...extra }, { merge:true });
  const persist = remember => au.setPersistence(auth, remember ? au.browserLocalPersistence : au.browserSessionPersistence);

  handle("login", async d => { await persist(d.remember); await au.signInWithEmailAndPassword(auth,d.email.trim(),d.password); location.hash="home"; });
  handle("register", async (d,f) => {
    check(d);
    if(d.password.length<8) throw Error("Use at least 8 characters for the password.");
    if(d.password!==d.confirm) throw Error("The two passwords do not match.");
    await persist(true);
    const { user } = await au.createUserWithEmailAndPassword(auth,d.email.trim(),d.password);
    await au.updateProfile(user,{ displayName:d.name.trim() }); paint(d.name.trim());
    await save(d,{ termsAcceptedAt:fs.serverTimestamp() }); f.reset(); location.hash="home";
  });
  $("#forgot").onclick = async () => {
    const f=$("#login"), email=f.email.value.trim();
    if(!auth) return say(f,"Setup needed first.");
    if(!email) return say(f,"Type your email above, then tap Forgot password.");
    try { await au.sendPasswordResetEmail(auth,email); say(f,"If that email has an account, a reset link is on its way."); }
    catch(x){ say(f, ERR[x.code] || x.message); }
  };
  handle("edit", async d => { check(d); await au.updateProfile(auth.currentUser,{ displayName:d.name.trim() }); await save(d); paint(d.name.trim()); return "Profile saved."; });
  handle("password", async (d,f) => {
    if(d.next.length<8) throw Error("Use at least 8 characters for the new password.");
    const u=auth.currentUser;
    await au.reauthenticateWithCredential(u, au.EmailAuthProvider.credential(u.email,d.current));
    await au.updatePassword(u,d.next); f.reset(); return "Password changed.";
  });
  $("#logout").onclick = async () => { await au.signOut(auth); location.hash="home"; location.reload(); };

  if(!auth){ document.body.className="out"; return; }
  au.onAuthStateChanged(auth, async u => {
    document.body.className = u ? "in" : "out";
    if(!u) return;
    if(u.displayName || !busy) paint(u.displayName);
    const f=$("#edit");
    try {
      const d=(await fs.getDoc(fs.doc(db,"users",u.uid))).data();
      f.elements.name.value=d?.name||u.displayName||""; f.elements.mobile.value=d?.mobile||""; $("#email").textContent=u.email;
      $("#role").hidden = !(await fs.getDoc(fs.doc(db,"admins",u.uid))).exists();
    } catch(x){ console.error(x); say(f,"Could not load your profile. Check the database rules."); }
  });
}
