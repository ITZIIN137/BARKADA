const auth = firebase.auth();
const db = firebase.firestore();
const root = document.getElementById("root");

let currentUserData = null;
let currentTab = "home";
let dataSaver = localStorage.getItem("dataSaver") === "true";
let darkMode = localStorage.getItem("darkMode") === "true";
if (darkMode) document.body.classList.add("dark");

function formatName(name, isVerified) {
  return `${name} ${isVerified ? '<span class="verified-badge">✔</span>' : ''}`;
}

auth.onAuthStateChanged((user) => {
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
    <div class="navbar"><h2>Barkada Lite</h2></div>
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
      uid: res.user.uid, name: name, isVerified: false, isProMode: false, followers: [],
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
      <span style="font-size:11px;">${dataSaver ? '⚡ Data Saver ON' : ''}</span>
    </div>
    <div class="nav-tabs">
      <button class="${currentTab === 'home' ? 'active' : ''}" onclick="switchTab('home')">Feed</button>
      <button class="${currentTab === 'friends' ? 'active' : ''}" onclick="switchTab('friends')">People</button>
      <button class="${currentTab === 'chat' ? 'active' : ''}" onclick="switchTab('chat')">Chat</button>
      <button class="${currentTab === 'notifs' ? 'active' : ''}" onclick="switchTab('notifs')">Alerts</button>
      <button class="${currentTab === 'profile' ? 'active' : ''}" onclick="switchTab('profile')">Profile</button>
      <button class="${currentTab === 'menu' ? 'active' : ''}" onclick="switchTab('menu')">Menu</button>
    </div>
    <div id="content"></div>
  `;

  if (currentTab === "home") renderHome();
  else if (currentTab === "friends") renderPeople();
  else if (currentTab === "chat") renderChat();
  else if (currentTab === "notifs") renderNotifs();
  else if (currentTab === "profile") renderProfile(auth.currentUser.uid);
  else if (currentTab === "menu") renderMenu();
}

function renderHome() {
  document.getElementById("content").innerHTML = `
    <div class="stories-bar" id="storiesBar">
      <div class="story-item story-add" onclick="addStory()">+ Add Story<br>(My Day)</div>
    </div>
    <div class="card">
      <div><strong>${formatName(currentUserData.name, currentUserData.isVerified)}</strong></div>
      <textarea id="postText" rows="2" placeholder="What's on your mind?"></textarea>
      <input type="text" id="postImg" placeholder="Optional Photo URL">
      <button onclick="createPost()">Post</button>
    </div>
    <div id="feed"></div>
  `;
  loadStories();
  loadFeed();
}

async function addStory() {
  const text = prompt("Enter your My Day / Story text:");
  if (!text) return;
  await db.collection("stories").add({
    uid: auth.currentUser.uid, authorName: currentUserData.name, isVerified: currentUserData.isVerified || false,
    text: text, createdAt: firebase.firestore.FieldValue.serverTimestamp()
  });
}

function loadStories() {
  db.collection("stories").orderBy("createdAt", "desc").limit(10).onSnapshot((snap) => {
    const bar = document.getElementById("storiesBar");
    if (!bar) return;
    let html = `<div class="story-item story-add" onclick="addStory()">+ Add Story<br>(My Day)</div>`;
    snap.forEach(doc => {
      const s = doc.data();
      html += `<div class="story-item" onclick="alert('${s.authorName}: ${s.text}')">
        <span>${s.text.substring(0, 35)}</span>
        <small>${formatName(s.authorName, s.isVerified)}</small>
      </div>`;
    });
    bar.innerHTML = html;
  });
}

async function createPost() {
  const text = document.getElementById("postText").value.trim();
  const img = document.getElementById("postImg").value.trim();
  if (!text && !img) return;
  await db.collection("posts").add({
    uid: auth.currentUser.uid, authorName: currentUserData.name, isVerified: currentUserData.isVerified || false,
    text: text, imageUrl: img, likes: [], comments: [], shares: 0,
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  });
  document.getElementById("postText").value = "";
  document.getElementById("postImg").value = "";
}

function loadFeed() {
  db.collection("posts").orderBy("createdAt", "desc").onSnapshot((snap) => {
    const feed = document.getElementById("feed");
    if (!feed) return;
    feed.innerHTML = "";
    snap.forEach((doc) => {
      const p = doc.data();
      const pid = doc.id;
      const likes = p.likes || [];
      const comments = p.comments || [];
      const isLiked = likes.includes(auth.currentUser.uid);

      let imgHtml = "";
      if (p.imageUrl) {
        imgHtml = dataSaver 
          ? `<div class="data-saver-box" onclick="this.outerHTML='<img class=post-img src=${p.imageUrl}>'">⚡ Data Saver: Tap to load photo</div>`
          : `<img class="post-img" src="${p.imageUrl}">`;
      }

      let commentsHtml = comments.map(c => `<div class="comment-item"><strong>${formatName(c.name, c.isVerified)}:</strong> ${c.text}</div>`).join("");

      feed.innerHTML += `
        <div class="card">
          <div class="post-header">
            <span class="post-author" onclick="renderProfile('${p.uid}')">${formatName(p.authorName, p.isVerified)}</span>
          </div>
          <p>${p.text}</p>
          ${imgHtml}
          <div class="post-stats">
            <span>👍❤️ ${likes.length} Reactions</span>
            <span>${comments.length} Comments · ${p.shares || 0} Shares</span>
          </div>
          <div class="post-actions">
            <button class="${isLiked ? 'liked' : ''}" onclick="reactPost('${pid}', '${p.uid}', ${isLiked})">${isLiked ? '❤️ Liked' : '👍 Like'}</button>
            <button onclick="document.getElementById('cbox-${pid}').style.display='block'">💬 Comment</button>
            <button onclick="sharePost('${pid}', '${p.authorName}', '${p.text}')">↗️ Share</button>
          </div>
          <div class="comment-box" id="cbox-${pid}" style="display:${comments.length ? 'block' : 'none'}">
            ${commentsHtml}
            <div style="display:flex;gap:4px;margin-top:6px;">
              <input type="text" id="cin-${pid}" placeholder="Write a comment..." style="margin:0;">
              <button style="width:auto;margin:0;" onclick="addComment('${pid}', '${p.uid}')">Send</button>
            </div>
          </div>
        </div>
      `;
    });
  });
}

async function reactPost(pid, ownerUid, isLiked) {
  const ref = db.collection("posts").doc(pid);
  if (isLiked) {
    await ref.update({ likes: firebase.firestore.FieldValue.arrayRemove(auth.currentUser.uid) });
  } else {
    await ref.update({ likes: firebase.firestore.FieldValue.arrayUnion(auth.currentUser.uid) });
    if (ownerUid !== auth.currentUser.uid) {
      await db.collection("notifications").add({
        toUid: ownerUid, text: `${currentUserData.name} reacted to your post.`, createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    }
  }
}

async function addComment(pid, ownerUid) {
  const input = document.getElementById(`cin-${pid}`);
  const text = input.value.trim();
  if (!text) return;
  await db.collection("posts").doc(pid).update({
    comments: firebase.firestore.FieldValue.arrayUnion({ name: currentUserData.name, isVerified: currentUserData.isVerified || false, text: text })
  });
  if (ownerUid !== auth.currentUser.uid) {
    await db.collection("notifications").add({
      toUid: ownerUid, text: `${currentUserData.name} commented on your post.`, createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  }
}

async function sharePost(pid, author, text) {
  await db.collection("posts").doc(pid).update({ shares: firebase.firestore.FieldValue.increment(1) });
  await db.collection("posts").add({
    uid: auth.currentUser.uid, authorName: currentUserData.name, isVerified: currentUserData.isVerified || false,
    text: `Shared from ${author}: "${text}"`, likes: [], comments: [], shares: 0,
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  });
  alert("Shared to your News Feed!");
}

async function renderPeople() {
  const content = document.getElementById("content");
  content.innerHTML = `<div class="card"><h3>People on Barkada</h3><div id="peopleList">Loading...</div></div>`;
  const snap = await db.collection("users").get();
  const list = document.getElementById("peopleList");
  list.innerHTML = "";
  snap.forEach(doc => {
    const u = doc.data();
    if (u.uid === auth.currentUser.uid) return;
    list.innerHTML += `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #eee;">
           async function renderPeople() {
  const content = document.getElementById("content");
  content.innerHTML = '<div class="card"><h3>People on Barkada</h3><div id="peopleList">Loading...</div></div>';
  const snap = await db.collection("users").get();
  const list = document.getElementById("peopleList");
  list.innerHTML = "";
  snap.forEach(function(doc) {
    const u = doc.data();
    if (u.uid === auth.currentUser.uid) return;
    list.innerHTML += '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #eee;">' +
      '<span class="post-author" onclick="renderProfile(\'' + u.uid + '\')">' + formatName(u.name, u.isVerified) + '<br><small style="color:#65676b;font-weight:normal;">' + (u.isProMode ? 'Digital Creator' : 'Barkada Member') + '</small></span>' +
      '<button style="width:auto;margin:0;padding:6px 12px;" onclick="renderProfile(\'' + u.uid + '\')">View</button>' +
    '</div>';
  });
}

function renderChat() {
  document.getElementById("content").innerHTML = '<div class="card">' +
      '<h3>💬 Barkada Messenger</h3>' +
      '<div id="chatBox" style="height:300px;overflow-y:auto;padding:8px;border:1px solid #eee;border-radius:6px;margin-top:8px;"></div>' +
      '<div style="display:flex;gap:6px;margin-top:8px;">' +
        '<input type="text" id="chatInput" placeholder="Type a message..." style="margin:0;">' +
        '<button style="width:auto;margin:0;" onclick="sendChat()">Send</button>' +
      '</div>' +
    '</div>';
  db.collection("messages").orderBy("createdAt", "asc").limitToLast(30).onSnapshot(function(snap) {
    const box = document.getElementById("chatBox");
    if (!box) return;
    box.innerHTML = "";
    snap.forEach(function(doc) {
      const m = doc.data();
      const isMe = m.uid === auth.currentUser.uid;
      box.innerHTML += '<div class="chat-msg ' + (isMe ? 'chat-me' : 'chat-them') + '">' +
        (!isMe ? '<div style="font-size:11px;font-weight:bold;margin-bottom:2px;">' + formatName(m.name, m.isVerified) + '</div>' : '') +
        m.text +
      '</div>';
    });
    box.scrollTop = box.scrollHeight;
  });
}

async function sendChat() {
  const input = document.getElementById("chatInput");
  const text = input.value.trim();
  if (!text) return;
  await db.collection("messages").add({
    uid: auth.currentUser.uid,
    name: currentUserData.name,
    isVerified: currentUserData.isVerified || false,
    text: text,
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  });
  input.value = "";
}

function renderNotifs() {
  document.getElementById("content").innerHTML = '<div class="card"><h3>🔔 Notifications</h3><div id="notifList">Loading...</div></div>';
  db.collection("notifications").where("toUid", "==", auth.currentUser.uid).onSnapshot(function(snap) {
    const list = document.getElementById("notifList");
    if (!list) return;
    list.innerHTML = snap.empty ? "<p style='margin-top:8px;'>No notifications yet.</p>" : "";
    snap.forEach(function(doc) {
      list.innerHTML += '<div style="padding:8px 0;border-bottom:1px solid #eee;font-size:14px;">' + doc.data().text + '</div>';
    });
  });
}

async function renderProfile(targetUid) {
  const content = document.getElementById("content");
  content.innerHTML = '<div class="card">Loading profile...</div>';
  const userDoc = await db.collection("users").doc(targetUid).get();
  if (!userDoc.exists) return;
  const user = userDoc.data();
  const isMe = targetUid === auth.currentUser.uid;
  const followers = user.followers || new Array();
  const isFollowing = followers.includes(auth.currentUser.uid);

  const postsSnap = await db.collection("posts").where("uid", "==", targetUid).get();
  let totalLikes = 0;
  let postsHtml = "";
  postsSnap.forEach(function(doc) {
    const p = doc.data();
    totalLikes += (p.likes ? p.likes.length : 0);
    postsHtml += '<div class="card"><p>' + p.text + '</p></div>';
  });

  content.innerHTML = '<div class="card">' +
      '<h2>' + formatName(user.name, user.isVerified) + '</h2>' +
      (user.isProMode ? '<div class="pro-tag">⭐ Digital Creator · Professional Mode</div>' : '') +
      '<p style="margin-top:8px;font-size:14px;color:#65676b;">' +
        '<strong>' + followers.length + '</strong> ' + (user.isProMode ? 'Followers' : 'Friends') + ' · <strong>' + postsSnap.size + '</strong> Posts' +
      '</p>' +
      (isMe ? '<button class="pro-btn" onclick="toggleProMode(' + (!user.isProMode) + ')">' + (user.isProMode ? 'Turn Off Professional Mode' : 'Turn On Professional Mode') + '</button>'
            : '<button class="' + (isFollowing ? 'secondary' : '') + '" onclick="toggleFollow(\'' + targetUid + '\', ' + isFollowing + ')">' + (isFollowing ? 'Following ✓' : (user.isProMode ? '+ Follow' : '+ Add Friend')) + '</button>') +
      (user.isProMode ? '<div class="pro-dashboard"><h4>📊 Professional Dashboard</h4><div class="pro-stats"><div><strong>' + (postsSnap.size * 15 + totalLikes) + '</strong><br><small>Post Reach</small></div><div><strong>' + totalLikes + '</strong><br><small>Engagement</small></div><div><strong>' + followers.length + '</strong><br><small>Followers</small></div></div></div>' : '') +
    '</div>' +
    '<h4 style="margin:12px 12px 0;">Posts</h4>' +
    (postsHtml || '<div class="card">No posts yet.</div>');
}

async function toggleProMode(enable) {
  await db.collection("users").doc(auth.currentUser.uid).update({ isProMode: enable });
}

async function toggleFollow(targetUid, isFollowing) {
  const ref = db.collection("users").doc(targetUid);
  if (isFollowing) await ref.update({ followers: firebase.firestore.FieldValue.arrayRemove(auth.currentUser.uid) });
  else await ref.update({ followers: firebase.firestore.FieldValue.arrayUnion(auth.currentUser.uid) });
  renderProfile(targetUid);
}

function renderMenu() {
  document.getElementById("content").innerHTML = '<div class="card">' +
      '<h3>⚙️ Barkada Lite Settings</h3>' +
      '<button class="secondary" onclick="toggleDataSaver()">⚡ Data Saver Mode: ' + (dataSaver ? 'ON (Click to Turn Off)' : 'OFF (Click to Turn On)') + '</button>' +
      '<button class="secondary" onclick="toggleDarkMode()">🌙 Dark Mode: ' + (darkMode ? 'ON (Click to Turn Off)' : 'OFF (Click to Turn On)') + '</button>' +
      '<button style="background:#e41e3f;margin-top:16px;" onclick="auth.signOut()">Log Out</button>' +
    '</div>';
}

function toggleDataSaver() {
  dataSaver = !dataSaver;
  localStorage.setItem("dataSaver", dataSaver);
  renderApp();
}

function toggleDarkMode() {
  darkMode = !darkMode;
  localStorage.setItem("darkMode", darkMode);
  document.body.classList.toggle("dark", darkMode);
  renderApp();
}
