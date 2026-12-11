const auth = firebase.auth();
const db = firebase.firestore();
const root = document.getElementById("root");

let currentUserData = null;
let currentTab = "home";

function formatName(name, isVerified) {
  return `${name} ${isVerified ? '<span class="verified-badge">✔</span>' : ''}`;
}

auth.onAuthStateChanged(async (user) => {
  if (user) {
    db.collection("users").doc(user.uid).onSnapshot((doc) => {
      currentUserData = doc.exists ? doc.data() : { uid: user.uid, name: user.email.split("@")[0], isVerified: false, isProMode: false, followers: [] };
      renderApp();
    });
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
  try { await auth.signInWithEmailAndPassword(document.getElementById("email").value, document.getElementById("password").value); } 
  catch (e) { alert(e.message); }
}

async function signup() {
  const name = document.getElementById("name").value || "Barkada User";
  try {
    const res = await auth.createUserWithEmailAndPassword(document.getElementById("email").value, document.getElementById("password").value);
    await db.collection("users").doc(res.user.uid).set({
      uid: res.user.uid,
      name: name,
      isVerified: false,
      isProMode: false,
      followers: [],
      following: [],
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  } catch (e) { alert(e.message); }
}

function switchTab(tab) {
  currentTab = tab;
  renderApp();
}

function renderApp() {
  root.innerHTML = `
    <div class="navbar">
      <h2>Barkada</h2>
      <button style="width:auto;padding:6px 12px;margin:0;background:#145dbf;" onclick="auth.signOut()">Log Out</button>
    </div>
    <div class="nav-tabs">
      <button class="${currentTab === 'home' ? 'active' : ''}" onclick="switchTab('home')">News Feed</button>
      <button class="${currentTab === 'profile' ? 'active' : ''}" onclick="switchTab('profile')">Profile</button>
    </div>
    <div id="content"></div>
  `;

  if (currentTab === "home") renderHome();
  else renderProfile(auth.currentUser.uid);
}

function renderHome() {
  document.getElementById("content").innerHTML = `
    <div class="card">
      <div><strong>${formatName(currentUserData.name, currentUserData.isVerified)}</strong></div>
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
    likes: [],
    views: 1,
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  });
  document.getElementById("postText").value = "";
}

function loadFeed() {
  db.collection("posts").orderBy("createdAt", "desc").onSnapshot((snap) => {
    const feed = document.getElementById("feed");
    if (!feed) return;
    feed.innerHTML = "";
    snap.forEach((doc) => {
      const p = doc.data();
      feed.innerHTML += `
        <div class="card">
          <div class="post-header">
            <span class="post-author" onclick="renderProfile('${p.uid}')">${formatName(p.authorName, p.isVerified)}</span>
          </div>
          <p>${p.text}</p>
        </div>
      `;
    });
  });
}

async function renderProfile(targetUid) {
  const content = document.getElementById("content");
  content.innerHTML = `<div class="card">Loading profile...</div>`;
  
  const userDoc = await db.collection("users").doc(targetUid).get();
  if (!userDoc.exists) return;
  const user = userDoc.data();
  const isMe = targetUid === auth.currentUser.uid;
  const followers = user.followers || [];
  const isFollowing = followers.includes(auth.currentUser.uid);

  const postsSnap = await db.collection("posts").where("uid", "==", targetUid).get();
  let totalLikes = 0;
  let postsHtml = "";
  postsSnap.forEach(doc => {
    const p = doc.data();
    totalLikes += (p.likes ? p.likes.length : 0);
    postsHtml += `<div class="card"><p>${p.text}</p></div>`;
  });

  content.innerHTML = `
    <div class="card">
      <h2>${formatName(user.name, user.isVerified)}</h2>
      ${user.isProMode ? `<div class="pro-tag">⭐ Digital Creator · Professional Mode</div>` : ''}
      <p style="margin-top:8px;font-size:14px;color:#65676b;">
        <strong>${followers.length}</strong> ${user.isProMode ? 'Followers' : 'Friends'} · <strong>${postsSnap.size}</strong> Posts
      </p>

      ${isMe ? `
        <button class="pro-btn" onclick="toggleProMode(${!user.isProMode})">
          ${user.isProMode ? 'Turn Off Professional Mode' : 'Turn On Professional Mode'}
        </button>
      ` : `
        <button class="${isFollowing ? 'secondary' : ''}" onclick="toggleFollow('${targetUid}', ${isFollowing})">
          ${isFollowing ? 'Following ✓' : (user.isProMode ? '+ Follow' : '+ Add Friend')}
        </button>
      `}

      ${user.isProMode ? `
        <div class="pro-dashboard">
          <h4>📊 Professional Dashboard</h4>
          <div class="pro-stats">
            <div><strong>${postsSnap.size * 12 + totalLikes}</strong><br><small>Post Reach</small></div>
            <div><strong>${totalLikes}</strong><br><small>Engagement</small></div>
            <div><strong>${followers.length}</strong><br><small>Followers</small></div>
          </div>
        </div>
      ` : ''}
    </div>
    <h4 style="margin:12px 12px 0;">Posts</h4>
    ${postsHtml || '<div class="card">No posts yet.</div>'}
  `;
}

async function toggleProMode(enable) {
  await db.collection("users").doc(auth.currentUser.uid).update({ isProMode: enable });
}

async function toggleFollow(targetUid, isFollowing) {
  const myUid = auth.currentUser.uid;
  const targetRef = db.collection("users").doc(targetUid);
  if (isFollowing) {
    await targetRef.update({ followers: firebase.firestore.FieldValue.arrayRemove(myUid) });
  } else {
    await targetRef.update({ followers: firebase.firestore.FieldValue.arrayUnion(myUid) });
  }
  renderProfile(targetUid);
}
