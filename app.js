const auth = firebase.auth();
const db = firebase.firestore();
const root = document.getElementById("root");

let currentUserData = null;

// Helper para sa Verified Badge
function formatName(name, isVerified) {
  return `${name} ${isVerified ? '<span class="verified-badge">✔</span>' : ''}`;
}

auth.onAuthStateChanged(async (user) => {
  if (user) {
    const doc = await db.collection("users").doc(user.uid).get();
    currentUserData = doc.exists ? doc.data() : { name: user.email.split("@")[0], isVerified: false };
    renderHome();
  } else {
    renderAuth();
  }
});

function renderAuth() {
  root.innerHTML = `
    <div class="navbar"><h2>Barkada</h2></div>
    <div class="card">
      <h3>Welcome to Barkada</h3>
      <input type="text" id="name" placeholder="Full Name (for Sign Up)">
      <input type="email" id="email" placeholder="Email Address">
      <input type="password" id="password" placeholder="Password">
      <button onclick="login()">Log In</button>
      <button class="secondary" onclick="signup()">Create New Account</button>
    </div>
  `;
}

async function login() {
  const email = document.getElementById("email").value;
  const pass = document.getElementById("password").value;
  try { await auth.signInWithEmailAndPassword(email, pass); } 
  catch (e) { alert(e.message); }
}

async function signup() {
  const name = document.getElementById("name").value || "Barkada User";
  const email = document.getElementById("email").value;
  const pass = document.getElementById("password").value;
  try {
    const res = await auth.createUserWithEmailAndPassword(email, pass);
    await db.collection("users").doc(res.user.uid).set({
      uid: res.user.uid,
      name: name,
      isVerified: false, // Gawing true sa Firebase Console para lumabas ang badge!
      isProMode: false,
      followers: [],
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  } catch (e) { alert(e.message); }
}

function renderHome() {
  root.innerHTML = `
    <div class="navbar">
      <h2>Barkada</h2>
      <button style="width:auto;padding:6px 12px;margin:0;background:#145dbf;" onclick="auth.signOut()">Log Out</button>
    </div>
    <div class="card">
      <div>Logged in as: <strong>${formatName(currentUserData.name, currentUserData.isVerified)}</strong></div>
      <textarea id="postText" rows="2" placeholder="What's on your mind?"></textarea>
      <button onclick="createPost()">Post</button>
    </div>
    <div id="feed"></div>
  `;
  loadFeed();
}

async function createPost() {
  const text = document.getElementById("postText").value.trim();
  if (!text) return;
  await db.collection("posts").add({
    uid: auth.currentUser.uid,
    authorName: currentUserData.name,
    isVerified: currentUserData.isVerified || false,
    text: text,
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  });
  document.getElementById("postText").value = "";
}

function loadFeed() {
  db.collection("posts").orderBy("createdAt", "desc").onSnapshot((snap) => {
    const feed = document.getElementById("feed");
    feed.innerHTML = "";
    snap.forEach((doc) => {
      const p = doc.data();
      feed.innerHTML += `
        <div class="card">
          <div class="post-header">
            <span class="post-author">${formatName(p.authorName, p.isVerified)}</span>
          </div>
          <p>${p.text}</p>
        </div>
      `;
    });
  });
}
