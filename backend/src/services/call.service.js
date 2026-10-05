const { createHmac } = require("node:crypto");

function getIceConfiguration(turn, userId, now = Date.now()) {
  const iceServers = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
  if (turn.urls.length) {
    if (turn.urls.some((url) => !/^turns?:\S+$/.test(url))) throw new Error("Invalid TURN_URLS configuration");
    let username = turn.username;
    let credential = turn.credential;
    if (turn.sharedSecret) {
      username = `${Math.floor(now / 1000) + 86400}:${userId}`;
      credential = createHmac("sha1", turn.sharedSecret).update(username).digest("base64");
    }
    if (!username || !credential) throw new Error("TURN credentials are not configured");
    iceServers.push({ urls: turn.urls, username, credential });
  }
  return { iceServers };
}

module.exports = { getIceConfiguration };
