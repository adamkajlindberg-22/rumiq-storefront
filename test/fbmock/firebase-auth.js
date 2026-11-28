const subs = []; let current = null;
const mk = (email, name, pid) => ({ uid: "u_" + email.replace(/\W/g, ""), email, displayName: name || "", providerData: [{ providerId: pid }], getIdToken: async () => "tok" });
const set = (u) => { current = u; subs.forEach((f) => f(u)); };
export function getAuth() { return { get currentUser() { return current; }, languageCode: "en" }; }
export function onAuthStateChanged(au, f) { subs.push(f); setTimeout(() => f(current), 0); }
export async function getRedirectResult() { return null; }
export class GoogleAuthProvider { constructor() { this.id = "google.com"; } }
export class OAuthProvider { constructor(id) { this.id = id; } addScope() {} }
export async function signInWithPopup(au, p) { if (window.__fbPopup === "blocked") { const e = new Error("blocked"); e.code = "auth/popup-blocked"; throw e; } const u = mk("google.user@example.com", "Gun Google", p.id); set(u); window.__fbCalls = (window.__fbCalls || []).concat("popup:" + p.id); return { user: u }; }
export async function signInWithRedirect(au, p) { window.__fbCalls = (window.__fbCalls || []).concat("redirect:" + p.id); }
const accounts = {};
export async function createUserWithEmailAndPassword(au, email, pass) { if (accounts[email]) { const e = new Error("x"); e.code = "auth/email-already-in-use"; throw e; } accounts[email] = pass; const u = mk(email, "", "password"); set(u); return { user: u }; }
export async function signInWithEmailAndPassword(au, email, pass) { if (accounts[email] !== pass) { const e = new Error("x"); e.code = "auth/invalid-credential"; throw e; } const u = mk(email, "", "password"); set(u); return { user: u }; }
export async function updateProfile(u, p) { u.displayName = p.displayName; }
export async function sendEmailVerification() {}
export async function sendPasswordResetEmail(au, email) { window.__fbReset = email; }
export async function signOut() { set(null); }
export async function deleteUser() { set(null); window.__fbDeleted = true; }
